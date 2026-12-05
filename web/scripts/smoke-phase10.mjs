#!/usr/bin/env node
/**
 * Phase 10 Vision timed smoke (Speed…Penalty + Practice no-rewards).
 * OTP stays 123456. No SMS.
 *
 * Usage: node scripts/smoke-phase10.mjs
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PHONE = process.env.PHONE || "09123456789";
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
  console.log(`smoke-phase10 → ${BASE}`);

  await step("login", async () => {
    await api("/api/auth/request-otp", { method: "POST", body: { phone: PHONE } });
    const { res, json } = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP },
    });
    assert(res.ok && json.ok, `verify ${JSON.stringify(json)}`);
  });

  await step("speed-start", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "speed", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 10, JSON.stringify(json));
    assert(json.ruleVersion === "speed-v1", "ruleVersion");
    assert(json.timerMode === "session", "timerMode");
    assert(json.sessionSeconds === 60, "sessionSeconds");
    assert(json.questions.every((q) => q.template === "CLASSIC_MCQ"), "classic bank");

    // Answer 3 then early-complete (simulates timer end).
    for (let i = 0; i < 3; i += 1) {
      const ans = await api("/api/solo/answer", {
        method: "POST",
        body: { matchId: json.matchId, questionIndex: i, selectedKey: "A", timeMs: 400 },
      });
      assert(ans.res.ok && ans.json.ok, `speed ans ${i}`);
      assert(ans.json.done !== true, "should not finish early on 3/30");
    }

    const end = await api("/api/solo/complete", {
      method: "POST",
      body: { matchId: json.matchId },
    });
    assert(end.res.ok && end.json.ok && end.json.done === true, JSON.stringify(end.json));
    assert(end.json.rewards, "speed rewards");
  });

  await step("survival-die", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "survival", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 10, JSON.stringify(json));
    assert(json.ruleVersion === "survival-v1", "ruleVersion");
    assert(json.timerMode === "question", "timerMode");
    assert(json.lives === 3, "lives");
    assert(json.secondsPerQuestion === 10, "per-q");

    // Answer until 3 wrong-ish or just complete early after a few.
    for (let i = 0; i < 2; i += 1) {
      const ans = await api("/api/solo/answer", {
        method: "POST",
        body: { matchId: json.matchId, questionIndex: i, selectedKey: "A", timeMs: 500 },
      });
      assert(ans.res.ok && ans.json.ok, `survival ans ${i}`);
    }
    const end = await api("/api/solo/complete", {
      method: "POST",
      body: { matchId: json.matchId },
    });
    assert(end.res.ok && end.json.ok && end.json.done === true, JSON.stringify(end.json));
    assert(end.json.rewards, "survival rewards");

    // Idempotent complete
    const again = await api("/api/solo/complete", {
      method: "POST",
      body: { matchId: json.matchId },
    });
    assert(again.res.ok && again.json.ok && again.json.alreadyDone === true, "idempotent");
  });

  await step("streak-break", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "streak", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 10, JSON.stringify(json));
    assert(json.ruleVersion === "streak-v1", "ruleVersion");
    assert(json.timerMode === "question", "timerMode");
    assert(json.lives === 1, "lives");
    assert(json.secondsPerQuestion === 12, "per-q");

    // One answer then early-complete (wrong/right both fine for engine smoke).
    const first = await api("/api/solo/answer", {
      method: "POST",
      body: {
        matchId: json.matchId,
        questionIndex: 0,
        selectedKey: "A",
        timeMs: 400,
      },
    });
    assert(first.res.ok && first.json.ok, `streak ans ${JSON.stringify(first.json)}`);
    if (first.json.isCorrect === true) {
      assert(first.json.done !== true, "streak should continue after first hit");
      const end = await api("/api/solo/complete", {
        method: "POST",
        body: { matchId: json.matchId },
      });
      assert(end.res.ok && end.json.ok && end.json.done === true, JSON.stringify(end.json));
      assert(end.json.rewards, "streak rewards");
    } else {
      // Client would call complete on lives=0; server still accepts early complete.
      const end = await api("/api/solo/complete", {
        method: "POST",
        body: { matchId: json.matchId },
      });
      assert(end.res.ok && end.json.ok && end.json.done === true, JSON.stringify(end.json));
      assert(end.json.rewards, "streak rewards after miss");
    }
  });

  await step("marathon-start", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "marathon", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 10, JSON.stringify(json));
    assert(json.ruleVersion === "marathon-v1", "ruleVersion");
    assert(json.timerMode === "question", "timerMode");
    assert(json.secondsPerQuestion === 15, "per-q");
    assert(json.lives == null, "no lives");

    for (let i = 0; i < 2; i += 1) {
      const ans = await api("/api/solo/answer", {
        method: "POST",
        body: { matchId: json.matchId, questionIndex: i, selectedKey: "A", timeMs: 500 },
      });
      assert(ans.res.ok && ans.json.ok, `marathon ans ${i}`);
    }
    const end = await api("/api/solo/complete", {
      method: "POST",
      body: { matchId: json.matchId },
    });
    assert(end.res.ok && end.json.ok && end.json.done === true, JSON.stringify(end.json));
    assert(end.json.rewards, "marathon rewards");
  });

  await step("penalty-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "penalty", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length === 5, JSON.stringify(json));
    assert(json.ruleVersion === "penalty-v1", "ruleVersion");
    assert(json.secondsPerQuestion === 8, "per-q");

    let last = null;
    for (let i = 0; i < 5; i += 1) {
      last = await api("/api/solo/answer", {
        method: "POST",
        body: { matchId: json.matchId, questionIndex: i, selectedKey: "B", timeMs: 300 },
      });
      assert(last.res.ok && last.json.ok, `penalty ans ${i}`);
    }
    assert(last.json.done === true, "penalty should finish on 5th");
    assert(last.json.rewards, "penalty rewards");
  });

  await step("practice-no-rewards", async () => {
    const before = await api("/api/auth/me");
    assert(before.res.ok && before.json.ok && before.json.user, "me before");
    const xp0 = before.json.user.xp;
    const coin0 = before.json.user.coin;

    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "practice", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length === 10, JSON.stringify(json));
    assert(json.ruleVersion === "practice-v1", "ruleVersion");
    assert(json.secondsPerQuestion === 20, "per-q");

    for (let i = 0; i < 2; i += 1) {
      const ans = await api("/api/solo/answer", {
        method: "POST",
        body: { matchId: json.matchId, questionIndex: i, selectedKey: "A", timeMs: 400 },
      });
      assert(ans.res.ok && ans.json.ok, `practice ans ${i}`);
    }
    const end = await api("/api/solo/complete", {
      method: "POST",
      body: { matchId: json.matchId },
    });
    assert(end.res.ok && end.json.ok && end.json.done === true, JSON.stringify(end.json));
    assert(end.json.rewards?.xp === 0 && end.json.rewards?.coin === 0, "zero rewards");
    assert((end.json.missionsTouched || []).length === 0, "no missions");

    const after = await api("/api/auth/me");
    assert(after.res.ok && after.json.ok, "me after");
    assert(after.json.user.xp === xp0, "xp unchanged");
    assert(after.json.user.coin === coin0, "coin unchanged");
  });

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
