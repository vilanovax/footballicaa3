#!/usr/bin/env node
/**
 * Retention smoke: login streak sync, check-in reward, idempotent claim.
 * OTP 123456. No SMS.
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PHONE = process.env.PHONE || "09127654321";
const OTP = process.env.OTP || "123456";

const jar = new Map();

function storeCookies(res) {
  const raw = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const list = raw.length ? raw : [res.headers.get("set-cookie")].filter(Boolean);
  for (const line of list) {
    const part = String(line).split(";")[0];
    const eq = part.indexOf("=");
    if (eq > 0) jar.set(part.slice(0, eq), part.slice(eq + 1));
  }
}

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function api(path, opts = {}) {
  const headers = {
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(opts.headers || {}),
  };
  const cookie = cookieHeader();
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  storeCookies(res);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { res, json };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const steps = [];
async function step(name, fn) {
  process.stdout.write(`· ${name} … `);
  await fn();
  steps.push(name);
  console.log("ok");
}

async function main() {
  console.log(`smoke-retention → ${BASE}`);

  await step("login", async () => {
    await api("/api/auth/request-otp", { method: "POST", body: { phone: PHONE } });
    const { res, json } = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP },
    });
    assert(res.ok && json.ok, `verify ${JSON.stringify(json)}`);
  });

  let xp0 = 0;
  let coin0 = 0;

  await step("status-sync", async () => {
    const me = await api("/api/auth/me");
    assert(me.res.ok && me.json.ok, "me");
    xp0 = me.json.user.xp;
    coin0 = me.json.user.coin;

    const { res, json } = await api("/api/retention");
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(json.streak >= 1, "streak");
    assert(typeof json.canCheckIn === "boolean", "canCheckIn");
    assert(json.checkInReward?.xp > 0, "checkIn reward");
  });

  await step("checkin", async () => {
    const status = await api("/api/retention");
    if (!status.json.canCheckIn) {
      console.log("(already checked in — skip claim assert)");
      return;
    }
    const { res, json } = await api("/api/retention", {
      method: "POST",
      body: { action: "checkin" },
    });
    assert(res.ok && json.ok && json.kind === "checkin", JSON.stringify(json));
    assert(json.reward?.xp > 0, "reward xp");

    const again = await api("/api/retention", {
      method: "POST",
      body: { action: "checkin" },
    });
    assert(again.res.status === 409, "idempotent checkin");

    const me = await api("/api/auth/me");
    assert(me.json.user.xp >= xp0 + json.reward.xp, "xp applied");
    assert(me.json.user.coin >= coin0 + json.reward.coin, "coin applied");
  });

  await step("status-after", async () => {
    const { res, json } = await api("/api/retention");
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(json.checkedInToday === true || json.canCheckIn === false, "checked");
  });

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
