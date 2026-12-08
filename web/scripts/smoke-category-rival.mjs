#!/usr/bin/env node
/**
 * Category Rival smoke: host create → pick category → 10 answers →
 * guest join/accept → guest 10 answers → completed.
 * OTP 123456. Requires `npm run dev`.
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

async function cancelActive(jar) {
  const mine = await api(jar, "/api/duel/mine");
  for (const item of mine.json.items || []) {
    await api(jar, "/api/duel/cancel", {
      method: "POST",
      body: { matchId: item.matchId, action: "CANCEL" },
    });
  }
}

async function answerAll(jar, matchId, label) {
  let last = null;
  for (let i = 0; i < 12; i++) {
    const play = await api(jar, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok, `${label} state: ${JSON.stringify(play.json)}`);
    if (play.json.waitingForOpponent || play.json.finished || play.json.step === "wait") {
      last = play.json;
      break;
    }
    if (play.json.match?.status === "COMPLETED" || play.json.step === "done") {
      last = play.json;
      break;
    }
    const qs = play.json.questions || [];
    const idx =
      typeof play.json.nextIndex === "number"
        ? play.json.nextIndex
        : qs.findIndex((_, n) => {
            const turn = (play.json.myTurns || []).find(
              (t) => t.questionIndex === (qs[n]?.index ?? n),
            );
            return !turn?.answeredAt;
          });
    assert(idx >= 0, `${label} no next i=${i}`);
    const q = qs[idx] || qs[0];
    const questionIndex = typeof q?.index === "number" ? q.index : idx;
    const ans = await api(jar, "/api/duel/answer", {
      method: "POST",
      body: { matchId, questionIndex, selectedKey: "A", timeMs: 900 },
    });
    assert(ans.res.ok && ans.json.ok !== false, `${label} ans ${i}: ${JSON.stringify(ans.json)}`);
    last = ans.json;
    if (ans.json.seatDone || ans.json.waitingForOpponent || ans.json.completed) break;
  }
  assert(last, `${label} empty`);
  return last;
}

async function main() {
  console.log(`smoke-category-rival → ${BASE} host=${HOST} guest=${GUEST}`);
  const host = makeJar();
  const guest = makeJar();

  await step("login-host", () => login(host, HOST));
  await step("login-guest", () => login(guest, GUEST));
  await step("clear-host", () => cancelActive(host));
  await step("clear-guest", () => cancelActive(guest));

  let matchId = "";
  let inviteCode = "";
  let categoryTitle = "";

  await step("create-rival", async () => {
    const { res, json } = await api(host, "/api/duel/create", {
      method: "POST",
      body: {
        kind: "FRIENDLY_DUEL",
        rule: "category-rival",
        market: "IR",
        locale: "fa",
        isPrivate: true,
      },
    });
    assert(res.ok && json.ok && json.matchId, `create: ${JSON.stringify(json)}`);
    assert(json.step === "pick", `step ${json.step}`);
    assert(String(json.ruleVersion || "").startsWith("category-rival"), "rule");
    assert(Array.isArray(json.offers) && json.offers.length >= 3, "offers");
    matchId = json.matchId;
    inviteCode = json.inviteCode;
  });

  await step("host-pick", async () => {
    const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.json.step === "pick", `pick state ${play.json.step}`);
    const offers = play.json.offers || [];
    const picked = await api(host, "/api/duel/category-rival/pick", {
      method: "POST",
      body: { matchId, categoryId: offers[0].id },
    });
    assert(picked.res.ok && picked.json.ok, `pick: ${JSON.stringify(picked.json)}`);
    assert(picked.json.questions?.length === 10, `q ${picked.json.questions?.length}`);
    categoryTitle = picked.json.categoryTitle || offers[0].titleFa;
    console.log(`\n  category «${categoryTitle}»`);
  });

  await step("host-play", async () => {
    const last = await answerAll(host, matchId, "host");
    assert(
      last.waitingForOpponent || last.nextStep === "wait" || last.seatDone,
      `host next ${JSON.stringify({ w: last.waitingForOpponent, s: last.seatDone })}`,
    );
  });

  await step("guest-accept", async () => {
    const { res, json } = await api(guest, "/api/duel/accept", {
      method: "POST",
      body: { inviteCode },
    });
    assert(res.ok && json.ok && json.matchId === matchId, `accept: ${JSON.stringify(json)}`);
  });

  await step("guest-play", async () => {
    const last = await answerAll(guest, matchId, "guest");
    assert(
      last.completed ||
        last.matchStatus === "COMPLETED" ||
        last.step === "done" ||
        last.finished,
      `guest end ${JSON.stringify(last).slice(0, 200)}`,
    );
  });

  await step("completed", async () => {
    const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok, `final ${JSON.stringify(play.json)}`);
    const status = play.json.match?.status || play.json.status;
    assert(
      status === "COMPLETED" || play.json.finished || play.json.step === "done",
      `status ${status}`,
    );
    assert(play.json.categoryTitle, "categoryTitle on result");
    const you = play.json.players?.find((p) => p.isYou);
    const opp = play.json.players?.find((p) => !p.isYou);
    assert(you && typeof you.score === "number", "you score");
    assert(opp && typeof opp.score === "number", "opp score");
    console.log(
      `\n  final ${you.score}-${opp.score} · ${play.json.categoryTitle}`,
    );
  });

  console.log(`\nPASS ${steps.length} steps match=${matchId} cat=${categoryTitle}`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
