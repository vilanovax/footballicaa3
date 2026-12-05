#!/usr/bin/env node
/**
 * Phase 06 Classic smoke — Auth → Solo → Report → Admin → Config.
 * OTP stays 123456 (Ship test). Requires `npm run dev` on BASE.
 *
 * Usage: node scripts/smoke-phase06.mjs
 * Env: BASE=http://localhost:3000 PHONE=09123456789 OTP=123456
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
  console.log(`smoke-phase06 → ${BASE} phone=${PHONE}`);

  await step("health", async () => {
    const { res, json } = await api("/api/health");
    assert(res.ok && json.ok !== false, `health failed: ${JSON.stringify(json)}`);
    assert(!("otpDevCode" in (json || {})), "health leaked otpDevCode");
  });

  await step("request-otp", async () => {
    const { res, json } = await api("/api/auth/request-otp", {
      method: "POST",
      body: { phone: PHONE },
    });
    assert(res.ok && json.ok, `request-otp: ${JSON.stringify(json)}`);
  });

  await step("verify-otp", async () => {
    const { res, json } = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP },
    });
    assert(res.ok && json.ok && json.user?.phone === PHONE, `verify: ${JSON.stringify(json)}`);
    assert(jar.size > 0, "session cookie missing");
  });

  await step("admin-me", async () => {
    const { res, json } = await api("/api/admin/me");
    assert(res.ok && json.ok, `admin/me: ${JSON.stringify(json)}`);
  });

  let matchId = "";
  let questionId = "";

  await step("solo-start", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.matchId, `solo/start: ${JSON.stringify(json)}`);
    assert(Array.isArray(json.questions) && json.questions.length === 10, "need 10 questions");
    matchId = json.matchId;
    questionId = json.questions[0].id;
    for (const q of json.questions) {
      assert(!("correctKey" in q), "deck leaked correctKey");
    }
  });

  await step("solo-answer-first", async () => {
    const { res, json } = await api("/api/solo/answer", {
      method: "POST",
      body: { matchId, questionIndex: 0, selectedKey: "A", timeMs: 1200 },
    });
    assert(res.ok && json.ok, `solo/answer: ${JSON.stringify(json)}`);
    assert(typeof json.isCorrect === "boolean", "missing grade");
  });

  await step("question-report", async () => {
    const { res, json } = await api("/api/questions/report", {
      method: "POST",
      body: { questionId, reason: "other", note: "smoke phase06" },
    });
    // 409 = already reported today — still fine for smoke
    assert(
      (res.ok && json.ok) || res.status === 409,
      `report: ${JSON.stringify(json)}`,
    );
  });

  await step("admin-reports", async () => {
    const { res, json } = await api("/api/admin/reports?status=OPEN&take=5");
    assert(res.ok && json.ok && Array.isArray(json.reports), `reports: ${JSON.stringify(json)}`);
  });

  await step("admin-config", async () => {
    const { res, json } = await api("/api/admin/config");
    assert(res.ok && json.ok && json.config, `config: ${JSON.stringify(json)}`);
    assert(json.config.otpDevCode === "123456" || json.config.otpDevCodeSet, "otp knobs missing");
    assert(typeof json.config.soloXpBase === "number", "balance knobs missing");
    assert(typeof json.config.eloProvisionalK === "number", "elo provisional missing");
  });

  await step("admin-stats", async () => {
    const { res, json } = await api("/api/admin/stats");
    assert(res.ok && json.ok && typeof json.stats?.openReports === "number", `stats: ${JSON.stringify(json)}`);
  });

  await step("duel-create-friendly", async () => {
    const { res, json } = await api("/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", market: "IR", locale: "fa" },
    });
    assert(
      (res.ok && json.ok && json.matchId) ||
        (res.status === 400 && String(json.error || "").includes("سقف")),
      `duel/create: ${JSON.stringify(json)}`,
    );
  });

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
