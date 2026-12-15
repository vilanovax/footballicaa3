#!/usr/bin/env node
/**
 * Play-first onboarding smoke:
 * pages → demo start/answer/result → OTP + welcome reward → identity → starter missions → week1 API
 * OTP 123456. No SMS.
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PHONE = process.env.PHONE || "09128880001";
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
    redirect: opts.redirect || "manual",
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  storeCookies(res);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { res, json, text };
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
  console.log(`smoke-onboarding → ${BASE}`);

  await step("root-ab-redirect", async () => {
    const { res } = await api("/", { redirect: "manual" });
    assert(
      res.status === 307 || res.status === 308 || res.status === 302,
      `expected redirect got ${res.status}`,
    );
    const loc = res.headers.get("location") || "";
    assert(
      loc.includes("/prototype/welcome") || loc.includes("/prototype/login"),
      `unexpected loc ${loc}`,
    );
    const setCookie = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie().join(";")
      : res.headers.get("set-cookie") || "";
    // Cookie may already exist from prior runs; redirect alone is enough.
    assert(loc.length > 0, "location");
    void setCookie;
  });

  await step("welcome-page", async () => {
    const { res, text } = await api("/prototype/welcome");
    assert(res.ok, `welcome ${res.status}`);
    assert(/چقدر فوتبال بلدی|بزن بریم/i.test(text), "welcome copy");
  });

  let demoId = "";
  let questions = [];

  await step("demo-start", async () => {
    const { res, json } = await api("/api/onboarding/demo/start", {
      method: "POST",
      body: {},
      headers: { Origin: BASE },
    });
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(json.demoId, "demoId");
    assert(Array.isArray(json.questions) && json.questions.length === 3, "3 questions");
    assert(!json.questions.some((q) => q.correctKey), "no correctKey leak");
    demoId = json.demoId;
    questions = json.questions;
  });

  await step("demo-answer-all", async () => {
    for (let i = 0; i < questions.length; i += 1) {
      const { res, json } = await api("/api/onboarding/demo/answer", {
        method: "POST",
        body: {
          demoId,
          questionIndex: i,
          selectedKey: questions[i].options[0]?.key || "A",
        },
        headers: { Origin: BASE },
      });
      assert(res.ok && json.ok, `q${i} ${JSON.stringify(json)}`);
      assert(typeof json.isCorrect === "boolean", "isCorrect");
      assert(json.correctKey, "reveal correctKey");
      if (i === questions.length - 1) {
        assert(json.done === true, "done on last");
      }
    }
  });

  await step("demo-result", async () => {
    const { res, json } = await api(`/api/onboarding/demo/${demoId}`);
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(json.status === "COMPLETED" || json.status === "CLAIMED", `status ${json.status}`);
    assert(typeof json.correctCount === "number", "correctCount");
    assert(json.welcomeReward?.xp > 0, "welcome reward preview");
  });

  await step("demo-result-page", async () => {
    const { res, text } = await api(`/prototype/demo/result?demo=${encodeURIComponent(demoId)}`);
    assert(res.ok, `result page ${res.status}`);
    assert(/ساخت حساب|پاداش خوشامدگویی/i.test(text), "result copy");
  });

  let needsOnboarding = false;
  let welcomeClaimed = false;

  await step("otp-with-demo-reward", async () => {
    await api("/api/auth/request-otp", {
      method: "POST",
      body: { phone: PHONE },
      headers: { Origin: BASE },
    });
    const { res, json } = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP, demoId },
      headers: { Origin: BASE },
    });
    assert(res.ok && json.ok, JSON.stringify(json));
    needsOnboarding = Boolean(json.needsOnboarding);
    welcomeClaimed = Boolean(json.welcomeRewardClaimed);
    // First time for this phone should claim; re-runs may already have claimed.
    if (json.isNewUser) {
      assert(welcomeClaimed, "new user should claim welcome reward");
      assert(json.welcomeReward?.xp > 0, "reward payload");
    }
  });

  await step("me-session", async () => {
    const { res, json } = await api("/api/auth/me");
    assert(res.ok && json.ok && json.user, JSON.stringify(json));
  });

  await step("identity-patch", async () => {
    const name = `اسموک${String(Date.now()).slice(-4)}`;
    const { res, json } = await api("/api/profile", {
      method: "PATCH",
      body: {
        displayName: name,
        username: `smoke_${String(Date.now()).slice(-6)}`,
        avatarKey: "08",
        favoriteClubSlug: "club-persepolis",
      },
      headers: { Origin: BASE },
    });
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(json.user?.displayName === name, "name saved");
    assert(json.user?.needsOnboarding === false, "onboarding cleared");
  });

  await step("starter-missions", async () => {
    const { res, json } = await api("/api/missions");
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(Array.isArray(json.starter), "starter board");
    assert(json.starter.length >= 4, `starter count ${json.starter.length}`);
    const fav = json.starter.find((m) => m.code === "starter_favorite");
    if (fav) {
      assert(fav.done === true || fav.progress >= 1, "favorite mission progressed");
    }
  });

  await step("week1-api", async () => {
    const { res, json } = await api("/api/onboarding/week1");
    assert(res.ok && json.ok, JSON.stringify(json));
    assert(typeof json.eligible === "boolean", "eligible");
    assert(typeof json.daysSinceSignup === "number", "days");
    assert(json.stats && typeof json.stats.matches === "number", "stats");
    // Brand-new account: not yet eligible (needs day 6+).
    if (json.daysSinceSignup < 6) {
      assert(json.eligible === false, "too early for week1");
    }
  });

  await step("onboarding-page", async () => {
    const { res } = await api("/prototype/onboarding");
    // May redirect client-side; HTML should still load.
    assert(res.ok || res.status === 307 || res.status === 308, `onboarding ${res.status}`);
  });

  console.log(`\nPASS ${steps.length} steps (phone=${PHONE}, welcomeClaimed=${welcomeClaimed}, needsOnboardingWas=${needsOnboarding})`);
}

main().catch((err) => {
  console.error("\nFAIL", err.message || err);
  process.exit(1);
});
