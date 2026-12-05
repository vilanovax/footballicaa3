#!/usr/bin/env node
/**
 * Vault smoke: deposit / withdraw / upgrade against DB.
 * OTP 123456. No SMS.
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PHONE = process.env.PHONE || "09127654322";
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
  console.log(`smoke-vault → ${BASE}`);

  await step("login", async () => {
    await api("/api/auth/request-otp", { method: "POST", body: { phone: PHONE } });
    const { res, json } = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP },
    });
    assert(res.ok && json.ok, `verify ${JSON.stringify(json)}`);
  });

  let before;

  await step("get-vault", async () => {
    const { res, json } = await api("/api/vault");
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(typeof json.money === "number", "money");
    assert(typeof json.vaultStored === "number", "vaultStored");
    assert(json.vaultLevel >= 1, "vaultLevel");
    assert(Array.isArray(json.tiers) && json.tiers.length === 5, "tiers");
    before = json;
  });

  await step("deposit-all", async () => {
    if (before.money <= 0 || before.freeSpace <= 0) {
      console.log("(skip — no money or full)");
      return;
    }
    const expected = Math.min(before.money, before.freeSpace);
    const { res, json } = await api("/api/vault", {
      method: "POST",
      body: { action: "deposit", amount: "all" },
    });
    assert(res.ok && json.ok && json.kind === "deposit", JSON.stringify(json));
    assert(json.moved === expected, `moved ${json.moved} vs ${expected}`);
    assert(json.vaultStored === before.vaultStored + expected, "stored");
    assert(json.money === before.money - expected, "wallet");
    before = json;
  });

  await step("withdraw-partial-then-rest", async () => {
    if (before.vaultStored <= 0) {
      console.log("(skip — empty vault)");
      return;
    }
    const take = Math.min(50, before.vaultStored);
    const { res, json } = await api("/api/vault", {
      method: "POST",
      body: { action: "withdraw", amount: take },
    });
    assert(res.ok && json.ok && json.kind === "withdraw", JSON.stringify(json));
    assert(json.moved === take, "moved");
    before = json;

    if (before.vaultStored > 0) {
      const all = await api("/api/vault", {
        method: "POST",
        body: { action: "withdraw", amount: "all" },
      });
      assert(all.res.ok && all.json.ok, JSON.stringify(all.json));
      assert(all.json.vaultStored === 0, "empty after all");
      before = all.json;
    }
  });

  await step("upgrade-if-affordable", async () => {
    const status = await api("/api/vault");
    assert(status.res.ok && status.json.ok, JSON.stringify(status.json));
    const next = status.json.nextTier;
    if (!next) {
      console.log("(max tier — skip)");
      return;
    }
    if (status.json.money < next.upgradeCost) {
      console.log(`(need ${next.upgradeCost - status.json.money} more — skip)`);
      return;
    }
    const { res, json } = await api("/api/vault", {
      method: "POST",
      body: { action: "upgrade" },
    });
    assert(res.ok && json.ok && json.kind === "upgrade", JSON.stringify(json));
    assert(json.vaultLevel === next.level, "level up");
    assert(json.paid === next.upgradeCost, "paid");
  });

  await step("me-includes-vault", async () => {
    const { res, json } = await api("/api/auth/me");
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(typeof json.user.vaultStored === "number", "me.vaultStored");
    assert(typeof json.user.vaultLevel === "number", "me.vaultLevel");
  });

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
