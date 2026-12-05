#!/usr/bin/env node
/**
 * Phase 08 Daily Challenge smoke.
 * OTP = 123456
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PHONE = process.env.PHONE || "09129876543";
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
  console.log(`smoke-phase08 → ${BASE} phone=${PHONE}`);

  await step("login", async () => {
    await api("/api/auth/request-otp", { method: "POST", body: { phone: PHONE } });
    const { res, json } = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP },
    });
    assert(res.ok && json.ok, JSON.stringify(json));
  });

  await step("daily-status", async () => {
    const { res, json } = await api("/api/daily");
    assert(res.ok && json.ok && json.rotation?.titleFa, JSON.stringify(json));
    assert(json.dayKey, "dayKey");
    assert(json.resetsAt, "resetsAt");
  });

  let matchId = "";
  let n = 0;

  await step("daily-start", async () => {
    const { res, json } = await api("/api/daily/start", { method: "POST", body: {} });
    if (res.status === 409) {
      console.log("(already done today — pass)");
      return;
    }
    assert(res.ok && json.ok && json.matchId, JSON.stringify(json));
    assert(Array.isArray(json.questions) && json.questions.length >= 5, "questions");
    matchId = json.matchId;
    n = json.questions.length;
    for (const q of json.questions) {
      assert(!("correctKey" in q), "leak correctKey");
      if (q.template === "HIGHER_LOWER") {
        assert(q.payload?.challenge?.value === undefined, "HL value leak");
      }
    }
  });

  if (matchId) {
    await step("daily-play-complete", async () => {
      let last = null;
      for (let i = 0; i < n; i += 1) {
        const { res, json } = await api("/api/solo/answer", {
          method: "POST",
          body: { matchId, questionIndex: i, selectedKey: "A", timeMs: 800 },
        });
        assert(res.ok && json.ok, `ans ${i}: ${JSON.stringify(json)}`);
        last = json;
      }
      assert(last?.done === true, "done");
      assert(last?.rewards, "rewards");
      assert(typeof last.rewards.fan === "number", "daily fan bonus");
    });

    await step("daily-locked", async () => {
      const { res, json } = await api("/api/daily/start", { method: "POST", body: {} });
      assert(res.status === 409 || (json.ok === false && String(json.error || "").includes("تمام")), JSON.stringify(json));
      const st = await api("/api/daily");
      assert(st.json.completed === true, "completed flag");
    });
  }

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
