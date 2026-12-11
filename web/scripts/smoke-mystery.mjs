#!/usr/bin/env node
/**
 * Mystery Player («من کی هستم؟») smoke:
 *  1) economy flags
 *  2) start solo match → first clue only
 *  3) search footballers (FA + alias)
 *  4) wrong guess → next clue + penalty path
 *  5) next clue request reduces potential score
 *  6) correct guess by id → reveal
 *  7) advance through remaining puzzles → finish + rewards
 *  8) disabled flag rejects start
 *
 * OTP 123456. Requires `npm run dev` on BASE (default localhost:3000).
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PHONE = process.env.PHONE || "09123456789";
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
    json = { raw: text.slice(0, 240) };
  }
  return { res, json };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function withRetry(fn, { tries = 4, label = "op" } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const msg = String(e?.message || e);
      const transient =
        msg.includes("Can't reach database") ||
        msg.includes("Timed out") ||
        msg.includes("expired transaction") ||
        msg.includes("P1001") ||
        msg.includes("P1017");
      if (!transient || i === tries - 1) throw e;
      process.stdout.write(`(retry ${label} ${i + 1}) `);
      await new Promise((r) => setTimeout(r, 2500 * (i + 1)));
    }
  }
  throw last;
}

const steps = [];
async function step(name, fn) {
  process.stdout.write(`· ${name} … `);
  await withRetry(fn, { label: name, tries: 3 });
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

/** Play through all mystery puzzles for the current seat. */
async function finishMysterySeat(jar, matchId, { expectWaiting = false } = {}) {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    let guard = 0;
    let last = {};
    while (guard++ < 20) {
      const st = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(matchId)}`);
      assert(st.res.ok && st.json.ok, `seat state: ${JSON.stringify(st.json)}`);
      if (st.json.finished) {
        last = { finished: true, ...st.json };
        return last;
      }
      if (st.json.waitingForOpponent || st.json.matchStatus === "WAITING") {
        if (expectWaiting) return { waiting: true, ...st.json };
        throw new Error("unexpected WAITING while finishing seat");
      }
      if (st.json.puzzle?.status === "ACTIVE") {
        const footballerId = await withRetry(async () => {
          const hand = await prisma.mysteryHand.findUnique({ where: { matchId } });
          assert(hand, "hand");
          const raw = hand.states;
          let puzzleId = null;
          const seatKey = String(st.json.seat ?? 0);
          if (raw && typeof raw === "object" && raw.v === 2) {
            const seat = raw.bySeat?.[seatKey];
            puzzleId = seat?.states?.[seat.currentIndex ?? 0]?.puzzleId;
          } else if (Array.isArray(raw)) {
            puzzleId = raw[hand.currentIndex]?.puzzleId;
          }
          assert(puzzleId, "current puzzleId");
          const puzzle = await prisma.mysteryPuzzle.findUnique({
            where: { id: puzzleId },
            select: { footballerId: true },
          });
          assert(puzzle?.footballerId, "footballerId");
          return puzzle.footballerId;
        }, { label: "puzzle-id", tries: 5 });
        const g = await api(jar, "/api/mystery/guess", {
          method: "POST",
          body: { matchId, footballerId },
        });
        assert(g.res.ok && g.json.ok && g.json.correct === true, `guess: ${JSON.stringify(g.json)}`);
      }
      const adv = await api(jar, "/api/mystery/advance", {
        method: "POST",
        body: { matchId },
      });
      assert(adv.res.ok && adv.json.ok, `advance: ${JSON.stringify(adv.json)}`);
      last = adv.json;
      if (adv.json.waitingForOpponent) {
        if (expectWaiting) return { waiting: true, ...adv.json };
        throw new Error("unexpected waitingForOpponent");
      }
      if (adv.json.matchDone) {
        return { matchDone: true, ...adv.json };
      }
    }
    throw new Error("seat did not finish in time");
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  console.log(`smoke-mystery → ${BASE} phone=${PHONE} guest=${GUEST}`);
  const jar = makeJar();
  let matchId = null;
  let firstPotential = null;
  let correctId = null;

  await step("login", async () => {
    await login(jar, PHONE);
  });

  await step("economy-flags", async () => {
    const e = await api(jar, "/api/economy");
    assert(e.res.ok && e.json.ok, `economy: ${JSON.stringify(e.json)}`);
    assert(
      typeof e.json.mysteryPlayerSoloEnabled === "boolean",
      "missing mysteryPlayerSoloEnabled",
    );
    assert(
      typeof e.json.mysteryPlayerDuelEnabled === "boolean",
      "missing mysteryPlayerDuelEnabled",
    );
    assert(e.json.mysteryPlayerSoloEnabled === true, "solo mystery should be enabled for smoke");
  });

  await step("start-match", async () => {
    const s = await api(jar, "/api/mystery/start", { method: "POST", body: {} });
    assert(s.res.ok && s.json.ok, `start: ${JSON.stringify(s.json)}`);
    assert(typeof s.json.matchId === "string", "matchId");
    assert(s.json.puzzle, "puzzle");
    assert(s.json.puzzle.cluesRevealed === 1, "only first clue open");
    assert(Array.isArray(s.json.puzzle.clues) && s.json.puzzle.clues.length === 1, "one clue text");
    assert(Array.isArray(s.json.puzzle.locked) && s.json.puzzle.locked.length === 4, "4 locked");
    assert(s.json.puzzle.potentialScore === 100, `potential ${s.json.puzzle.potentialScore}`);
    assert(s.json.puzzleCount >= 1 && s.json.puzzleCount <= 5, "puzzleCount 1..5");
    matchId = s.json.matchId;
    firstPotential = s.json.puzzle.potentialScore;
  });

  await step("state-roundtrip", async () => {
    const st = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(matchId)}`);
    assert(st.res.ok && st.json.ok, `state: ${JSON.stringify(st.json)}`);
    assert(st.json.matchId === matchId, "matchId match");
    assert(st.json.puzzle?.cluesRevealed === 1, "state clues");
  });

  await step("search-fa", async () => {
    const s = await api(jar, `/api/mystery/search?q=${encodeURIComponent("مسی")}`);
    assert(s.res.ok && s.json.ok, `search: ${JSON.stringify(s.json)}`);
    assert(Array.isArray(s.json.results), "results array");
    assert(s.json.results.length >= 1, "expected messi hit");
    const hit = s.json.results.find((r) => /مسی|Messi/i.test(`${r.nameFa} ${r.nameEn || ""}`));
    assert(hit, "messi in results");
  });

  await step("search-alias", async () => {
    const s = await api(jar, `/api/mystery/search?q=${encodeURIComponent("CR7")}`);
    assert(s.res.ok && s.json.ok, `alias: ${JSON.stringify(s.json)}`);
    assert(s.json.results.length >= 1, "CR7 should resolve");
  });

  await step("search-min-chars", async () => {
    const s = await api(jar, `/api/mystery/search?q=${encodeURIComponent("م")}`);
    assert(s.res.ok && s.json.ok, "short q ok");
    assert(Array.isArray(s.json.results) && s.json.results.length === 0, "too short → empty");
  });

  await step("wrong-guess-opens-clue", async () => {
    // Pick a random footballer from search that is likely wrong for first vague clue
    const s = await api(jar, `/api/mystery/search?q=${encodeURIComponent("بوفون")}`);
    assert(s.json.results?.length >= 1, "need buffon for wrong guess");
    const wrongId = s.json.results[0].id;
    const g = await api(jar, "/api/mystery/guess", {
      method: "POST",
      body: { matchId, footballerId: wrongId },
    });
    assert(g.res.ok && g.json.ok, `wrong guess: ${JSON.stringify(g.json)}`);
    assert(g.json.correct === false, "should be wrong");
    if (g.json.puzzleDone) {
      // Extremely unlucky if buffon was answer — skip remaining clue asserts
      console.log("(puzzle ended on wrong) ");
    } else {
      assert(g.json.puzzle, "puzzle after wrong");
      assert(g.json.puzzle.cluesRevealed === 2, `clues after wrong=${g.json.puzzle.cluesRevealed}`);
      assert(g.json.puzzle.wrongGuesses >= 1, "wrongGuesses");
      assert(
        g.json.puzzle.potentialScore <= firstPotential - 5,
        `penalty potential ${g.json.puzzle.potentialScore} vs ${firstPotential}`,
      );
    }
  });

  await step("request-next-clue", async () => {
    const st = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(matchId)}`);
    if (st.json.puzzle?.status !== "ACTIVE") {
      console.log("(skip clue — puzzle not active) ");
      return;
    }
    const before = st.json.puzzle.cluesRevealed;
    if (before >= 5) {
      console.log("(skip — already 5) ");
      return;
    }
    const c = await api(jar, "/api/mystery/clue", {
      method: "POST",
      body: { matchId },
    });
    assert(c.res.ok && c.json.ok, `clue: ${JSON.stringify(c.json)}`);
    assert(c.json.puzzle.cluesRevealed === before + 1, "clue +1");
    assert(
      c.json.puzzle.potentialScore < st.json.puzzle.potentialScore ||
        c.json.puzzle.wrongGuesses > 0,
      "potential should drop with more clues",
    );
  });

  await step("solve-current-with-db-answer", async () => {
    const st0 = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(matchId)}`);
    if (st0.json.puzzle?.status !== "ACTIVE") {
      console.log("(already done) ");
      return;
    }

    // Resolve answer id from DB (answer is intentionally not on client).
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    try {
      const hand = await prisma.mysteryHand.findUnique({ where: { matchId } });
      assert(hand, "mystery hand");
      const states = Array.isArray(hand.states) ? hand.states : [];
      const cur = states[hand.currentIndex];
      assert(cur?.puzzleId, "current puzzleId");
      const puzzle = await prisma.mysteryPuzzle.findUnique({
        where: { id: cur.puzzleId },
        select: { footballerId: true, footballer: { select: { nameFa: true } } },
      });
      assert(puzzle?.footballerId, "answer footballerId");
      correctId = puzzle.footballerId;

      const g = await api(jar, "/api/mystery/guess", {
        method: "POST",
        body: { matchId, footballerId: puzzle.footballerId },
      });
      assert(g.res.ok && g.json.ok, `correct guess: ${JSON.stringify(g.json)}`);
      assert(g.json.correct === true, "expected correct");
      assert(g.json.reveal?.solved === true, "reveal solved");
      assert(g.json.reveal?.nameFa === puzzle.footballer.nameFa, "reveal name match");
      assert(typeof g.json.reveal.score === "number" && g.json.reveal.score >= 5, "score >= 5");
      assert(g.json.reveal.wrongGuesses >= 1, "had prior wrong guess");
    } finally {
      await prisma.$disconnect();
    }
  });

  await step("advance-and-finish-match", async () => {
    let guard = 0;
    while (guard++ < 12) {
      const adv = await api(jar, "/api/mystery/advance", {
        method: "POST",
        body: { matchId },
      });
      assert(adv.res.ok && adv.json.ok, `advance: ${JSON.stringify(adv.json)}`);
      if (adv.json.matchDone) {
        assert(typeof adv.json.totalScore === "number", "totalScore");
        assert(typeof adv.json.solvedCount === "number", "solvedCount");
        assert(adv.json.rewards, "rewards on finish");
        assert(typeof adv.json.rewards.xp === "number", "xp");
        return;
      }
      // Finish remaining puzzles quickly via reveal to keep smoke bounded
      if (adv.json.puzzle) {
        await api(jar, "/api/mystery/reveal", {
          method: "POST",
          body: { matchId },
        });
      }
    }
    throw new Error("match did not finish");
  });

  await step("finished-state", async () => {
    const st = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(matchId)}`);
    assert(st.res.ok && st.json.ok, `final state: ${JSON.stringify(st.json)}`);
    assert(st.json.finished === true || st.json.status === "COMPLETED", "finished");
  });

  await step("admin-lists-when-admin", async () => {
    const fb = await api(jar, "/api/admin/mystery/footballers");
    if (fb.res.status === 403 || fb.res.status === 401) {
      console.log("(not admin — skip) ");
      return;
    }
    assert(fb.res.ok && fb.json.ok, `admin fb: ${JSON.stringify(fb.json)}`);
    assert((fb.json.footballers || []).length >= 20, `footballers ${fb.json.footballers?.length}`);
    const pz = await api(jar, "/api/admin/mystery/puzzles");
    assert(pz.res.ok && pz.json.ok, `admin pz: ${JSON.stringify(pz.json)}`);
    assert((pz.json.puzzles || []).length >= 20, `puzzles ${pz.json.puzzles?.length}`);
    const published = (pz.json.puzzles || []).filter((p) => p.isPublished);
    assert(published.length >= 20, "published >= 20");
    for (const p of published.slice(0, 20)) {
      assert(Array.isArray(p.clues) && p.clues.length === 5, `clues ${p.key}`);
      assert(p.footballer?.nameFa, `footballer on ${p.key}`);
    }
  });

  // Restore solo enabled if we toggled (only when admin)
  await step("toggle-disable-rejects-start", async () => {
    const cfgGet = await api(jar, "/api/admin/config");
    if (!cfgGet.res.ok || !cfgGet.json.ok) {
      console.log("(not admin — skip toggle) ");
      return;
    }
    const off = await api(jar, "/api/admin/config", {
      method: "PATCH",
      body: { mysteryPlayerSoloEnabled: false },
    });
    assert(off.res.ok && off.json.ok, `disable: ${JSON.stringify(off.json)}`);
    const blocked = await api(jar, "/api/mystery/start", { method: "POST", body: {} });
    assert(blocked.res.status === 403, `expected 403 got ${blocked.res.status}`);
    const on = await api(jar, "/api/admin/config", {
      method: "PATCH",
      body: { mysteryPlayerSoloEnabled: true },
    });
    assert(on.res.ok && on.json.ok, `re-enable: ${JSON.stringify(on.json)}`);
  });

  // —— Duel: host plays → WAITING → bot fill → COMPLETED ——
  let duelMatchId = null;

  await step("duel-enable-flag", async () => {
    const cfgGet = await api(jar, "/api/admin/config");
    if (!cfgGet.res.ok || !cfgGet.json.ok) {
      console.log("(not admin — assume duel flag) ");
      return;
    }
    const on = await api(jar, "/api/admin/config", {
      method: "PATCH",
      body: { mysteryPlayerDuelEnabled: true },
    });
    assert(on.res.ok && on.json.ok, `duel enable: ${JSON.stringify(on.json)}`);
  });

  await step("duel-clear-active", async () => {
    const mine = await api(jar, "/api/duel/mine");
    if (!mine.res.ok || !mine.json.ok) {
      console.log("(mine unavailable — skip clear) ");
      return;
    }
    for (const item of mine.json.items || []) {
      await api(jar, "/api/duel/cancel", {
        method: "POST",
        body: { matchId: item.matchId, action: "CANCEL" },
      });
    }
  });

  await step("duel-create", async () => {
    const c = await api(jar, "/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", rule: "mystery" },
    });
    assert(c.res.ok && c.json.ok, `duel create: ${JSON.stringify(c.json)}`);
    assert(c.json.ruleVersion?.startsWith("mystery"), "rule mystery");
    assert(typeof c.json.matchId === "string", "duel matchId");
    duelMatchId = c.json.matchId;
    const st = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(duelMatchId)}`);
    assert(st.res.ok && st.json.ok && st.json.duel === true, `duel state: ${JSON.stringify(st.json)}`);
    assert(st.json.puzzle?.cluesRevealed === 1, "duel first clue");
  });

  await step("duel-host-finish-seat", async () => {
    const last = await finishMysterySeat(jar, duelMatchId, { expectWaiting: true });
    assert(last.waiting === true || last.waitingForOpponent === true, "host waiting for bot");
  });

  await step("duel-fill-bot", async () => {
    const f = await api(jar, "/api/duel/fill-bot", {
      method: "POST",
      body: { matchId: duelMatchId },
    });
    assert(f.res.ok && f.json.ok, `fill-bot: ${JSON.stringify(f.json)}`);
    assert(f.json.status === "COMPLETED", `status ${f.json.status}`);
    assert(typeof f.json.botScore === "number", "botScore");
    assert(typeof f.json.hostScore === "number", "hostScore");
    assert(f.json.rewards, "host rewards after bot");
  });

  await step("duel-finished-state", async () => {
    const st = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(duelMatchId)}`);
    assert(st.res.ok && st.json.ok, `duel final: ${JSON.stringify(st.json)}`);
    assert(st.json.finished === true, "duel finished");
    assert(st.json.matchStatus === "COMPLETED", "match COMPLETED");
    assert(typeof st.json.opponentScore === "number", "opponentScore revealed");
    assert(typeof st.json.opponentName === "string" && st.json.opponentName.length > 0, "opponentName");
    assert(
      st.json.draw === true || st.json.won === true || st.json.won === false,
      "won/draw outcome",
    );
  });

  // —— Guest human duel: host seat → accept → guest seat → settle ——
  const guest = makeJar();
  let guestMatchId = null;

  await step("login-guest", () => login(guest, GUEST));

  await step("guest-clear-active", async () => {
    const mine = await api(guest, "/api/duel/mine");
    if (!mine.res.ok || !mine.json.ok) return;
    for (const item of mine.json.items || []) {
      await api(guest, "/api/duel/cancel", {
        method: "POST",
        body: { matchId: item.matchId, action: "CANCEL" },
      });
    }
  });

  await step("host-clear-before-guest-duel", async () => {
    const mine = await api(jar, "/api/duel/mine");
    if (!mine.res.ok || !mine.json.ok) return;
    for (const item of mine.json.items || []) {
      await api(jar, "/api/duel/cancel", {
        method: "POST",
        body: { matchId: item.matchId, action: "CANCEL" },
      });
    }
  });

  await step("guest-duel-create", async () => {
    const c = await api(jar, "/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", rule: "mystery" },
    });
    assert(c.res.ok && c.json.ok, `guest-duel create: ${JSON.stringify(c.json)}`);
    guestMatchId = c.json.matchId;
  });

  await step("guest-duel-host-seat", async () => {
    await finishMysterySeat(jar, guestMatchId, { expectWaiting: true });
  });

  await step("guest-duel-accept", async () => {
    const acc = await api(guest, "/api/duel/accept", {
      method: "POST",
      body: { matchId: guestMatchId },
    });
    assert(acc.res.ok && acc.json.ok, `accept: ${JSON.stringify(acc.json)}`);
    assert(acc.json.ruleVersion?.startsWith("mystery"), "guest mystery rule");
  });

  await step("guest-duel-guest-seat", async () => {
    const last = await finishMysterySeat(guest, guestMatchId, { expectWaiting: false });
    assert(last.matchDone === true || last.finished === true, "guest settles match");
  });

  await step("guest-duel-result-polish", async () => {
    const hostSt = await api(jar, `/api/mystery/state?matchId=${encodeURIComponent(guestMatchId)}`);
    const guestSt = await api(
      guest,
      `/api/mystery/state?matchId=${encodeURIComponent(guestMatchId)}`,
    );
    assert(hostSt.res.ok && hostSt.json.ok && hostSt.json.finished, "host finished view");
    assert(guestSt.res.ok && guestSt.json.ok && guestSt.json.finished, "guest finished view");
    assert(typeof hostSt.json.opponentName === "string", "host sees opponentName");
    assert(typeof guestSt.json.opponentName === "string", "guest sees opponentName");
    assert(typeof hostSt.json.opponentScore === "number", "host opponentScore");
    assert(
      hostSt.json.draw === true ||
        hostSt.json.won === true ||
        hostSt.json.won === false,
      "host outcome",
    );
  });

  let rankedMatchId = null;
  let hostRatingBefore = null;
  let guestRatingBefore = null;

  await step("ranked-clear-active", async () => {
    for (const who of [jar, guest]) {
      const mine = await api(who, "/api/duel/mine");
      if (!mine.res.ok || !mine.json.ok) continue;
      for (const item of mine.json.items || []) {
        await api(who, "/api/duel/cancel", {
          method: "POST",
          body: { matchId: item.matchId, action: "CANCEL" },
        });
      }
    }
  });

  await step("ranked-mystery-host-seat", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    try {
      const hostUser = await prisma.user.findUnique({
        where: { phone: PHONE },
        select: { id: true, ratingClassic: true },
      });
      const guestUser = await prisma.user.findUnique({
        where: { phone: GUEST },
        select: { id: true, ratingClassic: true },
      });
      assert(hostUser && guestUser, "host/guest users");
      hostRatingBefore = hostUser.ratingClassic;
      guestRatingBefore = guestUser.ratingClassic;
    } finally {
      await prisma.$disconnect();
    }

    const c = await api(jar, "/api/duel/create", {
      method: "POST",
      body: { kind: "RANKED_DUEL", rule: "mystery" },
    });
    assert(c.res.ok && c.json.ok, `ranked create: ${JSON.stringify(c.json)}`);
    assert(c.json.kind === "RANKED_DUEL", "kind RANKED_DUEL");
    assert(c.json.ruleVersion?.startsWith("mystery"), "ranked mystery rule");
    rankedMatchId = c.json.matchId;
    await finishMysterySeat(jar, rankedMatchId, { expectWaiting: true });
  });

  await step("ranked-mystery-join-queue", async () => {
    const join = await api(guest, "/api/duel/join", {
      method: "POST",
      body: { kind: "RANKED_DUEL", rule: "mystery" },
    });
    assert(join.res.ok && join.json.ok, `ranked join: ${JSON.stringify(join.json)}`);
    assert(join.json.matchId === rankedMatchId, "joined host ranked match");
  });

  await step("ranked-mystery-guest-seat-elo", async () => {
    const last = await finishMysterySeat(guest, rankedMatchId, { expectWaiting: false });
    assert(last.matchDone === true || last.finished === true, "ranked settles");
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    try {
      const seats = await prisma.matchPlayer.findMany({
        where: { matchId: rankedMatchId },
        select: {
          seat: true,
          score: true,
          ratingBefore: true,
          ratingDelta: true,
          user: { select: { phone: true, ratingClassic: true } },
        },
      });
      assert(seats.length === 2, "two seats");
      for (const s of seats) {
        assert(typeof s.ratingBefore === "number", `seat${s.seat} ratingBefore`);
        assert(typeof s.ratingDelta === "number", `seat${s.seat} ratingDelta`);
      }
      const hostSeat = seats.find((s) => s.user?.phone === PHONE);
      const guestSeat = seats.find((s) => s.user?.phone === GUEST);
      assert(hostSeat && guestSeat, "host/guest seats");
      assert(
        hostSeat.user.ratingClassic === hostSeat.ratingBefore + hostSeat.ratingDelta,
        "host elo applied",
      );
      assert(
        guestSeat.user.ratingClassic === guestSeat.ratingBefore + guestSeat.ratingDelta,
        "guest elo applied",
      );
      assert(
        hostSeat.user.ratingClassic !== hostRatingBefore ||
          guestSeat.user.ratingClassic !== guestRatingBefore ||
          hostSeat.score === guestSeat.score,
        "elo moved or draw",
      );
    } finally {
      await prisma.$disconnect();
    }
  });

  await step("daily-mystery-force", async () => {
    const start = await api(jar, "/api/daily/start", {
      method: "POST",
      body: { forceMode: "mystery", resetAttempt: true },
    });
    if (start.res.status === 403) {
      console.log("(not admin — skip daily force) ");
      return;
    }
    assert(start.res.ok && start.json.ok, `daily force: ${JSON.stringify(start.json)}`);
    assert(start.json.rotation?.mode === "mystery", "daily mode mystery");
    assert(typeof start.json.matchId === "string", "daily matchId");
    assert(
      typeof start.json.playPath === "string" && start.json.playPath.includes("mystery"),
      "daily playPath",
    );
    assert(start.json.questionCount === 3, `daily puzzle count ${start.json.questionCount}`);
    const done = await finishMysterySeat(jar, start.json.matchId, { expectWaiting: false });
    assert(done.matchDone === true || done.finished === true, "daily mystery finished");
    const status = await api(jar, "/api/daily");
    assert(status.res.ok && status.json.ok, `daily status: ${JSON.stringify(status.json)}`);
    assert(status.json.completed === true, "daily attempt completed");
    assert(status.json.attempt?.status === "COMPLETED", "attempt COMPLETED");
    assert(status.json.attempt?.matchId === start.json.matchId, "attempt match linked");
  });

  await step("mission-mystery-upsert", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    try {
      await prisma.missionDefinition.upsert({
        where: { code: "daily_mystery_1" },
        create: {
          code: "daily_mystery_1",
          titleFa: "یک «من کی هستم؟» کامل کن",
          period: "daily",
          metric: "mystery_match",
          metricValue: 0,
          target: 1,
          xpReward: 70,
          coinReward: 22,
          moneyReward: 180,
          isActive: true,
        },
        update: {
          metric: "mystery_match",
          titleFa: "یک «من کی هستم؟» کامل کن",
          isActive: true,
        },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  await step("duel-toggle-rejects-create", async () => {
    const cfgGet = await api(jar, "/api/admin/config");
    if (!cfgGet.res.ok || !cfgGet.json.ok) {
      console.log("(not admin — skip duel toggle) ");
      return;
    }
    const off = await api(jar, "/api/admin/config", {
      method: "PATCH",
      body: { mysteryPlayerDuelEnabled: false },
    });
    assert(off.res.ok && off.json.ok, `duel disable: ${JSON.stringify(off.json)}`);
    const blocked = await api(jar, "/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", rule: "mystery" },
    });
    assert(blocked.res.status === 403, `expected 403 got ${blocked.res.status}`);
    const on = await api(jar, "/api/admin/config", {
      method: "PATCH",
      body: { mysteryPlayerDuelEnabled: true },
    });
    assert(on.res.ok && on.json.ok, `duel re-enable: ${JSON.stringify(on.json)}`);
  });

  console.log(`\nOK ${steps.length} steps` + (correctId ? ` (solved id=${correctId.slice(0, 8)}…)` : ""));
}

main().catch((e) => {
  console.error("\nFAIL", e.message || e);
  process.exit(1);
});
