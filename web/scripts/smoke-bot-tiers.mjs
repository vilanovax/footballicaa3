#!/usr/bin/env node
/**
 * Bot difficulty tiers: pure select + Friendly fill-bot with tier payload.
 * OTP 123456. Requires `npm run dev`.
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

/** Mirror of selectBotTier for smoke without TS import. */
function selectBotTier(host, knobs) {
  const level = Math.max(1, Math.floor(host.level));
  const rating = Math.floor(host.ratingClassic);
  if (level >= knobs.botHardMinLevel || rating >= knobs.botHardMinRating) return "HARD";
  if (level >= knobs.botFairMinLevel || rating >= knobs.botFairMinRating) return "FAIR";
  return "EASY";
}

const steps = [];

async function step(name, fn) {
  process.stdout.write(`· ${name} … `);
  await fn();
  steps.push(name);
  console.log("ok");
}

async function main() {
  console.log(`smoke-bot-tiers → ${BASE} phone=${PHONE}`);

  await step("select-pure", async () => {
    const knobs = {
      botFairMinLevel: 5,
      botHardMinLevel: 15,
      botFairMinRating: 1050,
      botHardMinRating: 1250,
    };
    assert(selectBotTier({ level: 1, ratingClassic: 1000 }, knobs) === "EASY", "L1 → EASY");
    assert(selectBotTier({ level: 5, ratingClassic: 1000 }, knobs) === "FAIR", "L5 → FAIR");
    assert(selectBotTier({ level: 1, ratingClassic: 1100 }, knobs) === "FAIR", "R1100 → FAIR");
    assert(selectBotTier({ level: 20, ratingClassic: 1000 }, knobs) === "HARD", "L20 → HARD");
    assert(selectBotTier({ level: 1, ratingClassic: 1300 }, knobs) === "HARD", "R1300 → HARD");
  });

  await step("auth", async () => {
    const a = await api("/api/auth/request-otp", { method: "POST", body: { phone: PHONE } });
    assert(a.res.ok && a.json.ok, `otp: ${JSON.stringify(a.json)}`);
    const b = await api("/api/auth/verify-otp", {
      method: "POST",
      body: { phone: PHONE, otp: OTP },
    });
    assert(b.res.ok && b.json.ok, `verify: ${JSON.stringify(b.json)}`);
  });

  await step("admin-bot-knobs", async () => {
    const { res, json } = await api("/api/admin/config");
    assert(res.ok && json.ok && json.config, `config: ${JSON.stringify(json)}`);
    assert(typeof json.config.botEasyAccuracyPct === "number", "botEasyAccuracyPct missing");
    assert(typeof json.config.botFairAccuracyPct === "number", "botFairAccuracyPct missing");
    assert(typeof json.config.botHardAccuracyPct === "number", "botHardAccuracyPct missing");
    assert(typeof json.config.botFairMinLevel === "number", "botFairMinLevel missing");
    assert(typeof json.config.botHardMinRating === "number", "botHardMinRating missing");
  });

  await step("admin-bots-seed", async () => {
    const seed = await api("/api/admin/bots", {
      method: "POST",
      body: { seedDefaults: true },
    });
    assert(seed.res.ok && seed.json.ok, `seed: ${JSON.stringify(seed.json)}`);
    const list = await api("/api/admin/bots?take=20");
    assert(list.res.ok && list.json.ok && (list.json.bots?.length ?? 0) >= 3, "bots list empty");
  });

  await step("clear-active-duels", async () => {
    const mine = await api("/api/duel/mine");
    assert(mine.res.ok && mine.json.ok !== false, `mine: ${JSON.stringify(mine.json)}`);
    for (const item of mine.json.items || []) {
      await api("/api/duel/cancel", {
        method: "POST",
        body: { matchId: item.matchId, action: "CANCEL" },
      });
    }
  });

  let matchId = "";
  let questionCount = 10;

  await step("duel-create", async () => {
    const { res, json } = await api("/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", market: "IR", locale: "fa" },
    });
    assert(res.ok && json.ok && json.matchId, `create: ${JSON.stringify(json)}`);
    matchId = json.matchId;
    questionCount = Array.isArray(json.questions) ? json.questions.length : 10;
    assert(questionCount > 0, "create returned no questions");
  });

  await step("duel-answer-all", async () => {
    for (let i = 0; i < questionCount; i++) {
      const play = await api(`/api/duel/${encodeURIComponent(matchId)}`);
      assert(play.res.ok && play.json.ok !== false, `play ${i}: ${JSON.stringify(play.json)}`);
      if (play.json.finished || play.json.waitingForOpponent) break;
      const idx = play.json.nextIndex;
      assert(typeof idx === "number", `nextIndex missing at ${i}`);
      const ans = await api("/api/duel/answer", {
        method: "POST",
        body: { matchId, questionIndex: idx, selectedKey: "A", timeMs: 2500 },
      });
      assert(ans.res.ok && ans.json.ok !== false, `answer ${i}: ${JSON.stringify(ans.json)}`);
    }
  });

  await step("fill-bot-tier", async () => {
    const { res, json } = await api("/api/duel/fill-bot", {
      method: "POST",
      body: { matchId },
    });
    assert(res.ok && json.ok && json.isBotMatch, `fill-bot: ${JSON.stringify(json)}`);
    assert(["EASY", "FAIR", "HARD"].includes(json.botTier), `bad tier: ${json.botTier}`);
    assert(typeof json.botCorrect === "number", "botCorrect missing");
    assert(typeof json.botAccuracyPct === "number", "botAccuracyPct missing");
    assert(typeof json.botDisplayName === "string" && json.botDisplayName.length > 0, "name");
    assert(json.botPersonaId, `persona missing: ${JSON.stringify(json)}`);
  });

  await step("admin-matches", async () => {
    const list = await api("/api/admin/matches?bot=1&take=5");
    assert(list.res.ok && list.json.ok, `matches: ${JSON.stringify(list.json)}`);
    assert((list.json.matches?.length ?? 0) >= 1, "no bot matches");
    const detail = await api(`/api/admin/matches?id=${encodeURIComponent(matchId)}`);
    assert(detail.res.ok && detail.json.ok && detail.json.match?.id === matchId, "match detail");
    assert(
      (detail.json.match.players || []).some((p) => p.isBot && p.botPersona),
      "detail missing bot persona",
    );
  });

  console.log(`\nPASS ${steps.length} steps`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
