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
    assert(typeof first.payload?.anchor?.value === "number", "anchor value visible");
    assert(first.payload?.challenge?.value === undefined, "HL must not leak hidden value");
    assert(json.secondsPerQuestion === 0, "no timer");
    let ended = false;
    for (let i = 0; i < json.questions.length; i += 1) {
      const ans = await api("/api/solo/answer", {
        method: "POST",
        body: { matchId: json.matchId, questionIndex: i, selectedKey: "A", timeMs: 900 },
      });
      assert(ans.res.ok && ans.json.ok, `answer ${i}: ${JSON.stringify(ans.json)}`);
      assert(typeof ans.json.reveal?.challengeValue === "number", "reveal hidden value");
      if (ans.json.done) {
        ended = true;
        assert(ans.json.record && typeof ans.json.record.higherBestStreak === "number", "streak record");
        break;
      }
    }
    assert(ended, "higher run ends");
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

  await step("kit-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "kit", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 5, JSON.stringify(json));
    assert(json.ruleVersion === "kit-v1", "ruleVersion");
    const first = json.questions[0];
    assert(first.template === "VISUAL_ASSET", "template");
    assert(first.payload?.kind === "kit", "kind");
    assert(typeof first.payload?.svg === "string" && first.payload.svg.includes("<svg"), "svg");
    assert(!first.payload.svg.toLowerCase().includes("<script"), "no script");
    assert(first.options.length === 4, "MCQ options");
    await answerAll(json.matchId, json.questions.length);
  });

  await step("logo-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "logo", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 5, JSON.stringify(json));
    assert(json.ruleVersion === "logo-v1", "ruleVersion");
    const first = json.questions[0];
    assert(first.template === "VISUAL_ASSET", "template");
    assert(first.payload?.kind === "logo", "kind");
    assert(typeof first.payload?.svg === "string" && first.payload.svg.includes("<svg"), "svg");
    assert(typeof first.payload?.hardZoom === "boolean", "hardZoom flag");
    assert(first.options.length === 4, "MCQ options");
    await answerAll(json.matchId, json.questions.length);
  });

  await step("silhouette-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "silhouette", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 5, JSON.stringify(json));
    assert(json.ruleVersion === "silhouette-v1", "ruleVersion");
    const first = json.questions[0];
    assert(first.template === "VISUAL_ASSET", "template");
    assert(first.payload?.kind === "silhouette", "kind");
    assert(typeof first.payload?.svg === "string" && first.payload.svg.includes("<svg"), "svg");
    assert(typeof first.payload?.showHint === "boolean", "showHint");
    if (first.payload.showHint) {
      assert(first.payload.hintFa, "hint present when showHint");
    } else {
      assert(first.payload.hintFa === undefined, "hard must not leak hint");
    }
    assert(first.options.length === 4, "MCQ options");
    await answerAll(json.matchId, json.questions.length);
  });

  await step("stadium-full", async () => {
    const { res, json } = await api("/api/solo/start", {
      method: "POST",
      body: { mode: "stadium", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.questions?.length >= 5, JSON.stringify(json));
    assert(json.ruleVersion === "stadium-v1", "ruleVersion");
    const first = json.questions[0];
    assert(first.template === "VISUAL_ASSET", "template");
    assert(first.payload?.kind === "stadium", "kind");
    assert(typeof first.payload?.svg === "string" && first.payload.svg.includes("<svg"), "svg");
    assert(typeof first.payload?.showCity === "boolean", "showCity");
    if (first.payload.showCity) {
      assert(first.payload.cityFa, "city when showCity");
    } else {
      assert(first.payload.cityFa === undefined, "hard must not leak city");
    }
    assert(first.options.length === 4, "MCQ options");
    await answerAll(json.matchId, json.questions.length);
  });

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
