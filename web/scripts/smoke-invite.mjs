#!/usr/bin/env node
/**
 * Private invite duel: host creates private → finishes → guest joins by code.
 * OTP 123456. Needs two phones (host admin + guest).
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const HOST = process.env.PHONE || "09123456789";
const GUEST = process.env.PHONE2 || "09121112233";
const OTP = process.env.OTP || "123456";

function makeJar() {
  const jar = new Map();
  return {
    store(res) {
      const raw =
        typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
      const list = raw.length ? raw : [res.headers.get("set-cookie")].filter(Boolean);
      for (const line of list) {
        const part = String(line).split(";")[0];
        const eq = part.indexOf("=");
        if (eq > 0) jar.set(part.slice(0, eq), part.slice(eq + 1));
      }
    },
    header() {
      return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    },
  };
}

async function api(jar, path, opts = {}) {
  const headers = {
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(opts.headers || {}),
  };
  const cookie = jar.header();
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  jar.store(res);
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

async function login(jar, phone) {
  await api(jar, "/api/auth/request-otp", { method: "POST", body: { phone } });
  const v = await api(jar, "/api/auth/verify-otp", {
    method: "POST",
    body: { phone, otp: OTP },
  });
  assert(v.res.ok && v.json.ok, `verify ${phone}: ${JSON.stringify(v.json)}`);
}

async function main() {
  console.log(`smoke-invite → ${BASE} host=${HOST} guest=${GUEST}`);
  const host = makeJar();
  const guest = makeJar();

  await step("login-host", () => login(host, HOST));
  await step("login-guest", () => login(guest, GUEST));

  await step("clear-host-duels", async () => {
    const mine = await api(host, "/api/duel/mine");
    for (const item of mine.json.items || []) {
      await api(host, "/api/duel/cancel", {
        method: "POST",
        body: { matchId: item.matchId },
      });
    }
  });

  let matchId = "";
  let inviteCode = "";

  await step("create-private", async () => {
    const { res, json } = await api(host, "/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", market: "IR", locale: "fa", isPrivate: true },
    });
    assert(res.ok && json.ok && json.matchId, `create: ${JSON.stringify(json)}`);
    assert(json.isPrivate === true, "not private");
    assert(typeof json.inviteCode === "string" && json.inviteCode.length === 6, "inviteCode");
    matchId = json.matchId;
    inviteCode = json.inviteCode;
  });

  await step("host-answer-all", async () => {
    for (let i = 0; i < 10; i++) {
      const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
      if (play.json.finished || play.json.waitingForOpponent) break;
      const idx = play.json.nextIndex;
      assert(typeof idx === "number", `nextIndex ${i}`);
      const ans = await api(host, "/api/duel/answer", {
        method: "POST",
        body: { matchId, questionIndex: idx, selectedKey: "A", timeMs: 2000 },
      });
      assert(ans.res.ok && ans.json.ok !== false, `answer ${i}: ${JSON.stringify(ans.json)}`);
    }
  });

  await step("guest-join-code", async () => {
    const { res, json } = await api(guest, "/api/duel/accept", {
      method: "POST",
      body: { inviteCode },
    });
    assert(res.ok && json.ok && json.matchId === matchId, `join: ${JSON.stringify(json)}`);
  });

  await step("not-in-open-queue", async () => {
    const open = await api(guest, "/api/duel/join", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL" },
    });
    // private already taken by guest — open join should not return this match as empty seat
    if (open.res.ok && open.json.matchId === matchId) {
      throw new Error("private match leaked into open join");
    }
  });

  console.log(`\nPASS ${steps.length} steps code=${inviteCode}`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
