#!/usr/bin/env node
/**
 * Phase 07 Content Modes smoke.
 * OTP stays 123456.
 *
 * Usage: node scripts/smoke-phase07.mjs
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

async function answerAll(matchId, n) {
  for (let i = 0; i < n; i += 1) {
    const { res, json } = await api("/api/solo/answer", {
      method: "POST",
      body: { matchId, questionIndex: i, selectedKey: "A", timeMs: 900 },
    });
    assert(res.ok && json.ok, `answer ${i}: ${JSON.stringify(json)}`);
    if (i === n - 1) {
      assert(json.done === true, "last answer should complete");
      assert(json.rewards, "rewards missing on complete");
    }
  }
}

async function main() {
  console.log(`smoke-phase07 → ${BASE}`);

  await step("login", async () => {
    await api("/api/auth/request-otp", { method: "POST", body: { phone: PHONE } });
    const { res, json } = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP },
    });
    assert(res.ok && json.ok, `verify ${JSON.stringify(json)}`);
  });

  await step("categories", async () => {
    const { res, json } = await api("/api/content/categories?market=IR&locale=fa");
    assert(res.ok && json.ok && json.categories?.length > 0, JSON.stringify(json));
  });

  await step("classic-filtered", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "classic", market: "IR", locale: "fa", categorySlugs: ["legends"] },
    });
    assert(
      (res.ok && json.ok && json.questions?.length >= 5) ||
        (res.status === 400 && String(json.error || "").includes("استخر")),
      JSON.stringify(json),
    );
    if (json.ok) {
      assert(json.mode === "classic", "mode");
      for (const q of json.questions) {
        assert(q.template === "CLASSIC_MCQ", "classic template");
        assert(!("correctKey" in q), "leak");
      }
    }
  });

  await step("career-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "career", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 5, JSON.stringify(json));
    assert(json.ruleVersion === "career-v1", "ruleVersion");
    const first = json.questions[0];
    assert(first.template === "CAREER_PATH", "template");
    assert(first.payload?.clubs?.length > 0, "career payload");
    await answerAll(json.matchId, json.questions.length);
  });

  await step("higher-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "higher", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 5, JSON.stringify(json));
    const first = json.questions[0];
    assert(first.template === "HIGHER_LOWER", "template");
    assert(first.options.length === 2, "HL options");
    assert(first.payload?.anchor?.name, "anchor");
    assert(first.payload?.challenge?.name, "challenge");
    assert(
      first.payload?.anchor?.value === undefined &&
        first.payload?.challenge?.value === undefined,
      "HL must not leak values",
    );
    await answerAll(json.matchId, json.questions.length);
  });

  await step("missing-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "missing", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 5, JSON.stringify(json));
    assert(json.ruleVersion === "missing-v1", "ruleVersion");
    const first = json.questions[0];
    assert(first.template === "MISSING_XI", "template");
    assert(first.payload?.slots?.length === 11, "slots");
    assert(typeof first.payload?.blankIndex === "number", "blankIndex");
    assert(first.payload?.teamName, "teamName");
    assert(first.options.length === 4, "MCQ options");
    const blankSlot = first.payload.slots[first.payload.blankIndex];
    assert(blankSlot && (blankSlot.name == null || blankSlot.name === ""), "blank slot empty");
    await answerAll(json.matchId, json.questions.length);
  });

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
