#!/usr/bin/env node
/**
 * TicTacToe hand smoke (human vs human classic private duel):
 * enable flag → create private classic → both finish decks → grid opens →
 * wrong-turn / wrong-name / accept / line-win → match completes.
 *
 * OTP 123456. Needs `npm run dev` + published fa boards.
 *
 *   node scripts/smoke-tictactoe.mjs
 */

import { PrismaClient } from "@prisma/client";

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const HOST = process.env.PHONE || "09123456789";
const GUEST = process.env.PHONE2 || "09121112233";
const OTP = process.env.OTP || "123456";
/** Short-lived client per DB check so we don't sit on the pool during API hammering. */
async function withPrisma(fn) {
  const prisma = new PrismaClient();
  try {
    return await fn(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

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
    json = { raw: text.slice(0, 400) };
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
  for (let i = 0; i < 14; i++) {
    const play = await api(jar, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok !== false, `${label} state: ${JSON.stringify(play.json)}`);
    last = play.json;
    if (
      play.json.step === "grid" ||
      play.json.step === "wait" ||
      play.json.step === "done" ||
      play.json.gridOpened ||
      play.json.waitingForOpponent ||
      play.json.finished ||
      play.json.match?.status === "COMPLETED"
    ) {
      break;
    }
    const qs = play.json.questions || [];
    let idx = play.json.nextIndex;
    if (typeof idx !== "number") {
      const unanswered = qs.find((q) => q && typeof q.index === "number");
      idx = unanswered?.index;
    }
    assert(typeof idx === "number", `${label} no nextIndex @${i}: ${JSON.stringify({
      step: play.json.step,
      finished: play.json.finished,
      keys: Object.keys(play.json),
    })}`);
    const q = qs.find((row) => row.index === idx) || qs[idx];
    const selectedKey =
      q?.correctKey ||
      q?.options?.find((o) => o?.isCorrect)?.key ||
      "A";
    let ans = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      ans = await api(jar, "/api/duel/answer", {
        method: "POST",
        body: { matchId, questionIndex: idx, selectedKey, timeMs: 900 },
      });
      if (ans.res.ok && ans.json.ok !== false) break;
      const msg = String(ans.json.error || "");
      if (msg.includes("Transaction") || ans.res.status >= 500) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      break;
    }
    assert(ans && ans.res.ok && ans.json.ok !== false, `${label} answer ${i}: ${JSON.stringify(ans?.json)}`);
    last = ans.json;
    if (ans.json.gridOpened || ans.json.seatDone) {
      if (ans.json.gridOpened) break;
    }
  }
  return last;
}

async function loadCellAnswers(matchId) {
  return withPrisma(async (prisma) => {
    const hand = await prisma.ticTacToeHand.findUnique({
      where: { matchId },
      include: {
        board: {
          include: {
            cells: { include: { answers: true }, orderBy: { index: "asc" } },
          },
        },
      },
    });
    assert(hand, `no hand for ${matchId}`);
    const byIndex = new Map();
    for (const cell of hand.board.cells) {
      byIndex.set(
        cell.index,
        cell.answers.map((a) => a.canonical).filter(Boolean),
      );
    }
    return { hand, byIndex, title: hand.board.titleFa };
  });
}

function pickName(byIndex, cellIndex, used) {
  const names = byIndex.get(cellIndex) || [];
  for (const name of names) {
    const key = name.replace(/[\u200c\u200d\u200e\u200f\s]+/g, "").toLowerCase();
    if (!used.has(key)) {
      used.add(key);
      return name;
    }
  }
  throw new Error(`no unused answer for cell ${cellIndex}`);
}

async function main() {
  console.log(`smoke-tictactoe → ${BASE} host=${HOST} guest=${GUEST}`);
  const host = makeJar();
  const guest = makeJar();

  await step("login-host", () => login(host, HOST));
  await step("login-guest", () => login(guest, GUEST));

  await step("enable-flag-admin", async () => {
    const { res, json } = await api(host, "/api/admin/config", {
      method: "PATCH",
      body: { ticTacToeEnabled: true },
    });
    assert(res.ok && json.ok, `enable: ${JSON.stringify(json)}`);
    assert(json.config?.ticTacToeEnabled === true, "flag not true in response");
  });

  await step("published-boards", async () => {
    const n = await withPrisma((prisma) =>
      prisma.ticTacToe.count({ where: { isPublished: true, locale: "fa" } }),
    );
    assert(n >= 1, `need published fa boards, got ${n}`);
  });

  await step("clear-duels", async () => {
    await cancelActive(host);
    await cancelActive(guest);
  });

  let matchId = "";
  let inviteCode = "";

  await step("create-private-classic", async () => {
    const { res, json } = await api(host, "/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", market: "IR", locale: "fa", isPrivate: true },
    });
    assert(res.ok && json.ok && json.matchId, `create: ${JSON.stringify(json)}`);
    assert(!json.rule || json.rule === "classic" || !json.ruleVersion?.includes("tactical"), "not classic");
    matchId = json.matchId;
    inviteCode = json.inviteCode;
    const hand = await withPrisma((prisma) =>
      prisma.ticTacToeHand.findUnique({ where: { matchId } }),
    );
    assert(hand && hand.status === "PENDING", `hand not PENDING: ${JSON.stringify(hand)}`);
  });

  await step("host-finish-deck", async () => {
    const last = await answerAll(host, matchId, "host");
    assert(last.finished || last.seatDone || last.waitingForOpponent || last.step === "wait", `host not waiting: ${JSON.stringify(last)}`);
  });

  await step("guest-join", async () => {
    const { res, json } = await api(guest, "/api/duel/accept", {
      method: "POST",
      body: { inviteCode },
    });
    assert(res.ok && json.ok && json.matchId === matchId, `join: ${JSON.stringify(json)}`);
  });

  let hostScoreBeforeGrid = 0;

  await step("guest-finish-opens-grid", async () => {
    const last = await answerAll(guest, matchId, "guest");
    // Prefer explicit gridOpened from last answer; else poll state.
    let opened = Boolean(last.gridOpened || last.step === "grid");
    if (!opened) {
      for (let i = 0; i < 8; i++) {
        const st = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
        if (st.json.step === "grid" || st.json.grid?.status === "OPEN") {
          opened = true;
          hostScoreBeforeGrid = st.json.score ?? 0;
          break;
        }
        if (st.json.step === "done" || st.json.match?.status === "COMPLETED") {
          const hand = await withPrisma((prisma) =>
            prisma.ticTacToeHand.findUnique({ where: { matchId } }),
          );
          throw new Error(`match completed without grid: ${JSON.stringify({
            step: st.json.step,
            status: st.json.match?.status,
            hand,
          })}`);
        }
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    assert(opened, `grid did not open: ${JSON.stringify(last)}`);
    const hand = await withPrisma((prisma) =>
      prisma.ticTacToeHand.findUnique({ where: { matchId } }),
    );
    assert(hand?.status === "OPEN", `hand status ${hand?.status}`);
    const hostState = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
    hostScoreBeforeGrid = hostState.json.score ?? 0;
    assert(hostState.json.step === "grid", `host step=${hostState.json.step}`);
    assert(hostState.json.grid?.yourTurn === true, "host should have grid turn");
    assert(Array.isArray(hostState.json.grid?.cells) && hostState.json.grid.cells.length === 9, "9 cells");
  });

  const { byIndex, title } = await loadCellAnswers(matchId);
  console.log(`  board=${title}`);
  const used = new Set();

  await step("reject-wrong-turn-guest", async () => {
    const name = pickName(byIndex, 0, new Set()); // don't pollute used yet
    const { res, json } = await api(guest, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 0, name },
    });
    assert(res.status === 400, `expected 400 got ${res.status} ${JSON.stringify(json)}`);
    assert(String(json.error || "").includes("نوبت"), `msg: ${JSON.stringify(json)}`);
  });

  await step("reject-wrong-name-passes-turn", async () => {
    const { res, json } = await api(host, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 0, name: "بازیکن ساختگی تست ۱۲۳" },
    });
    assert(res.ok && json.ok, `wrong-name transport: ${JSON.stringify(json)}`);
    assert(json.accepted === false, "should reject unknown name");
    assert(json.completed !== true, "should not complete on one miss");
    // Missed claim still rotates seat — guest must move next.
    const guestState = await api(guest, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(guestState.json.step === "grid", `guest step=${guestState.json.step}`);
    assert(guestState.json.grid?.yourTurn === true, "guest should have turn after host miss");
  });

  // Guest takes 3 / 5 / 7 so they never form a line before host closes 0-1-2.
  await step("guest-claim-3", async () => {
    const name = pickName(byIndex, 3, used);
    const { res, json } = await api(guest, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 3, name },
    });
    assert(res.ok && json.ok && json.accepted === true, `claim3: ${JSON.stringify(json)}`);
    assert(json.grid?.status === "OPEN", "guest must not finish early");
  });

  await step("host-claim-0", async () => {
    const name = pickName(byIndex, 0, used);
    const { res, json } = await api(host, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 0, name },
    });
    assert(res.ok && json.ok && json.accepted === true, `claim0: ${JSON.stringify(json)}`);
    assert(json.grid?.cells?.[0]?.owner === 0, "owner seat0");
  });

  await step("guest-claim-5", async () => {
    const name = pickName(byIndex, 5, used);
    const { res, json } = await api(guest, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 5, name },
    });
    assert(res.ok && json.ok && json.accepted === true, `claim5: ${JSON.stringify(json)}`);
    assert(json.grid?.status === "OPEN", "guest must not finish on 3+5");
  });

  await step("reject-duplicate-name", async () => {
    const moves = await withPrisma((prisma) =>
      prisma.ticTacToeMove.findMany({
        where: { hand: { matchId }, accepted: true },
        orderBy: { createdAt: "asc" },
        take: 1,
      }),
    );
    assert(moves[0], "need prior accepted move");
    const { res, json } = await api(host, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 1, name: moves[0].rawName },
    });
    assert(res.ok && json.ok && json.accepted === false, `dup should fail soft: ${JSON.stringify(json)}`);
    assert(String(json.call || "").includes("قبلاً"), `call: ${json.call}`);
  });

  await step("guest-claim-7-after-dup", async () => {
    const name = pickName(byIndex, 7, used);
    const { res, json } = await api(guest, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 7, name },
    });
    assert(res.ok && json.ok && json.accepted === true, `claim7: ${JSON.stringify(json)}`);
    assert(json.grid?.status === "OPEN", "guest 3/5/7 must stay OPEN");
  });

  await step("host-claim-1", async () => {
    const name = pickName(byIndex, 1, used);
    const { res, json } = await api(host, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 1, name },
    });
    assert(res.ok && json.ok && json.accepted === true, `claim1: ${JSON.stringify(json)}`);
  });

  await step("guest-claim-8", async () => {
    const name = pickName(byIndex, 8, used);
    const { res, json } = await api(guest, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 8, name },
    });
    assert(res.ok && json.ok && json.accepted === true, `claim8: ${JSON.stringify(json)}`);
    assert(json.grid?.status === "OPEN", "still open before host line");
  });

  await step("host-line-win-claim-2", async () => {
    const name = pickName(byIndex, 2, used);
    const before = hostScoreBeforeGrid;
    const { res, json } = await api(host, "/api/duel/grid-move", {
      method: "POST",
      body: { matchId, cellIndex: 2, name },
    });
    assert(res.ok && json.ok && json.accepted === true, `claim2: ${JSON.stringify(json)}`);
    assert(json.grid?.status === "SCORED" || json.completed === true, `not scored: ${JSON.stringify(json)}`);
    assert(
      String(json.call || "").includes("گل") || json.grid?.goalSeat === 0,
      `no goal call: ${JSON.stringify(json)}`,
    );
    assert(
      typeof json.score === "number" && json.score >= before + 100,
      `score ${json.score} expected >= ${before + 100}`,
    );
  });

  await step("match-completed", async () => {
    let done = false;
    for (let i = 0; i < 10; i++) {
      const st = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
      if (st.json.step === "done" || st.json.match?.status === "COMPLETED") {
        done = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert(done, "match not COMPLETED after grid score");
    const hand = await withPrisma((prisma) =>
      prisma.ticTacToeHand.findUnique({ where: { matchId } }),
    );
    assert(hand?.status === "SCORED", `hand ${hand?.status}`);
    assert(hand?.goalSeat === 0, `goalSeat ${hand?.goalSeat}`);
  });

  await step("bot-skips-grid", async () => {
    await cancelActive(host);
    const created = await api(host, "/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", market: "IR", locale: "fa", isPrivate: true },
    });
    assert(created.res.ok && created.json.matchId, `bot create: ${JSON.stringify(created.json)}`);
    const mid = created.json.matchId;
    const pending = await withPrisma((prisma) =>
      prisma.ticTacToeHand.findUnique({ where: { matchId: mid } }),
    );
    assert(pending?.status === "PENDING", "bot match should attach PENDING hand");
    await answerAll(host, mid, "host-bot");
    const fill = await api(host, "/api/duel/fill-bot", {
      method: "POST",
      body: { matchId: mid },
    });
    if (!fill.res.ok && !String(fill.json.error || "").includes("ربات")) {
      console.log(`(fill-bot ${fill.res.status} ${JSON.stringify(fill.json)})`);
    }
    let skippedOrDone = false;
    for (let i = 0; i < 20; i++) {
      const hand = await withPrisma((prisma) =>
        prisma.ticTacToeHand.findUnique({ where: { matchId: mid } }),
      );
      const st = await api(host, `/api/duel/${encodeURIComponent(mid)}`);
      if (hand?.status === "SKIPPED" || st.json.match?.status === "COMPLETED" || st.json.step === "done") {
        if (hand?.status === "OPEN") throw new Error("bot match left grid OPEN");
        skippedOrDone = true;
        break;
      }
      if (st.json.step === "grid") throw new Error("bot match opened human grid");
      await new Promise((r) => setTimeout(r, 300));
    }
    assert(skippedOrDone, "bot path did not skip/complete");
  });

  console.log(`\nPASS ${steps.length} steps match=${matchId}`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exitCode = 1;
});
