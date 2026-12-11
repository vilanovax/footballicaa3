#!/usr/bin/env node
/**
 * Higher / Lower smoke:
 *  1) Solo sudden-death start → answer with correctKey → first miss ends
 *  2) Duel: host create (rule=higher) → host streak → WAITING
 *     guest join → guest streak → COMPLETED (compare scores)
 *
 * OTP 123456. Requires `npm run dev` on BASE (default localhost:3000).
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
    json = { raw: text.slice(0, 240) };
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

function pickKey(q, preferCorrect, forceWrong) {
  const correct = String(q?.correctKey || "A").toUpperCase();
  if (forceWrong) return correct === "A" ? "B" : "A";
  if (preferCorrect) return correct;
  return "A";
}

/** Play higher duel seat until miss or deck end. */
async function playHigherSeat(jar, matchId, label, opts = {}) {
  const maxCorrect = opts.maxCorrect ?? 99;
  const forceMissAt = opts.forceMissAt; // 0-based correct count before forced miss
  let streak = 0;
  let last = null;

  for (let i = 0; i < 20; i++) {
    const play = await api(jar, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok, `${label} state: ${JSON.stringify(play.json)}`);

    if (
      play.json.waitingForOpponent ||
      play.json.finished ||
      play.json.step === "wait" ||
      play.json.step === "done" ||
      play.json.match?.status === "COMPLETED"
    ) {
      last = play.json;
      break;
    }

    const qs = play.json.questions || [];
    const idx =
      typeof play.json.nextIndex === "number"
        ? play.json.nextIndex
        : qs.findIndex((q, n) => {
            const qi = typeof q.index === "number" ? q.index : n;
            const turn = (play.json.myTurns || []).find((t) => t.questionIndex === qi);
            return !turn?.answeredAt;
          });
    assert(idx >= 0 && qs[idx], `${label} no next i=${i} next=${play.json.nextIndex}`);
    const q = qs[idx];
    const questionIndex = typeof q.index === "number" ? q.index : idx;

    const forceWrong =
      typeof forceMissAt === "number" ? streak >= forceMissAt : streak >= maxCorrect;
    const selectedKey = pickKey(q, true, forceWrong);

    const ans = await api(jar, "/api/duel/answer", {
      method: "POST",
      body: { matchId, questionIndex, selectedKey, timeMs: 0 },
    });
    assert(ans.res.ok && ans.json.ok !== false, `${label} ans ${i}: ${JSON.stringify(ans.json)}`);

    if (ans.json.reveal) {
      assert(
        typeof ans.json.reveal.anchorValue === "number" &&
          typeof ans.json.reveal.challengeValue === "number",
        `${label} reveal incomplete`,
      );
    }

    if (ans.json.isCorrect) streak += 1;
    last = { ...ans.json, streak };
    if (ans.json.seatDone || ans.json.done || ans.json.waitingForOpponent || ans.json.completed) {
      break;
    }
    if (!ans.json.isCorrect) break;
  }

  assert(last, `${label} empty`);
  return last;
}

async function main() {
  console.log(`smoke-higher → ${BASE} host=${HOST} guest=${GUEST}`);
  const host = makeJar();
  const guest = makeJar();
  const report = { solo: null, duel: null };

  await step("login-host", () => login(host, HOST));
  await step("login-guest", () => login(guest, GUEST));
  await step("clear-host", () => cancelActive(host));
  await step("clear-guest", () => cancelActive(guest));

  await step("flag-on", async () => {
    const econ = await api(host, "/api/economy");
    assert(econ.res.ok && econ.json.ok, `economy: ${JSON.stringify(econ.json)}`);
    assert(econ.json.higherLowerEnabled === true, "higherLowerEnabled is off");
  });

  // ── Solo sudden death ──────────────────────────────────────────
  await step("solo-start", async () => {
    const start = await api(host, "/api/solo/start", {
      method: "POST",
      body: { mode: "higher", market: "IR", locale: "fa" },
    });
    assert(start.res.ok && start.json.ok, `solo start: ${JSON.stringify(start.json)}`);
    assert(start.json.matchId, "solo matchId missing");
    assert(
      Array.isArray(start.json.questions) && start.json.questions.length >= 5,
      `solo deck thin: ${start.json.questions?.length}`,
    );
    assert(start.json.secondsPerQuestion === 0, "solo should be untimed");
    assert(
      start.json.ruleVersion === "higher-v1" || start.json.mode === "higher",
      `solo rule: ${start.json.ruleVersion}`,
    );
    const q0 = start.json.questions[0];
    assert(q0.correctKey, "solo q0 missing correctKey");
    assert(q0.payload?.anchor?.name, "solo q0 missing anchor");
    assert(q0.payload?.challenge?.name, "solo q0 missing challenge name");
    assert(
      q0.payload?.challenge?.value === undefined,
      "solo leaked challenge value to client",
    );
    report.solo = {
      matchId: start.json.matchId,
      deck: start.json.questions.length,
      questions: start.json.questions,
    };
  });

  await step("solo-correct-then-miss", async () => {
    const { matchId, questions } = report.solo;
    let streak = 0;
    // Answer first correctly if possible
    const q0 = questions[0];
    const ok0 = await api(host, "/api/solo/answer", {
      method: "POST",
      body: {
        matchId,
        questionIndex: 0,
        selectedKey: String(q0.correctKey).toUpperCase(),
        timeMs: 0,
      },
    });
    assert(ok0.res.ok && ok0.json.ok, `solo ans0: ${JSON.stringify(ok0.json)}`);
    assert(ok0.json.isCorrect === true, "solo first should be correct");
    assert(ok0.json.reveal, "solo missing reveal on correct");
    assert(ok0.json.done !== true, "solo should continue after first correct");
    streak = 1;

    // Force a miss on question 1
    const q1 = questions[1];
    assert(q1, "need at least 2 questions");
    const wrong = String(q1.correctKey).toUpperCase() === "A" ? "B" : "A";
    const miss = await api(host, "/api/solo/answer", {
      method: "POST",
      body: { matchId, questionIndex: 1, selectedKey: wrong, timeMs: 0 },
    });
    assert(miss.res.ok && miss.json.ok, `solo miss: ${JSON.stringify(miss.json)}`);
    assert(miss.json.isCorrect === false, "solo miss should be wrong");
    assert(miss.json.done === true, "solo miss must end run");
    assert(miss.json.reveal, "solo miss missing reveal");
    assert(typeof miss.json.score === "number", "solo score missing");
    assert(miss.json.score === streak, `solo score expected ${streak} got ${miss.json.score}`);
    report.solo.streak = streak;
    report.solo.finalScore = miss.json.score;
    report.solo.record = miss.json.record ?? null;
  });

  // ── Higher duel ────────────────────────────────────────────────
  await step("duel-create", async () => {
    const created = await api(host, "/api/duel/create", {
      method: "POST",
      body: {
        kind: "FRIENDLY_DUEL",
        rule: "higher",
        market: "IR",
        locale: "fa",
        isPrivate: true,
      },
    });
    assert(created.res.ok && created.json.ok, `duel create: ${JSON.stringify(created.json)}`);
    assert(created.json.matchId, "duel matchId missing");
    assert(
      String(created.json.ruleVersion || "").startsWith("higher"),
      `duel ruleVersion: ${created.json.ruleVersion}`,
    );
    assert(created.json.secondsPerQuestion === 0, "duel should be untimed");
    assert(
      Array.isArray(created.json.questions) && created.json.questions.length >= 5,
      `duel deck thin: ${created.json.questions?.length}`,
    );
    const q0 = created.json.questions[0];
    assert(q0.payload?.challenge?.value === undefined, "duel leaked challenge value");
    report.duel = {
      matchId: created.json.matchId,
      inviteCode: created.json.inviteCode,
      deck: created.json.questions.length,
    };
  });

  await step("duel-host-streak-then-miss", async () => {
    const last = await playHigherSeat(host, report.duel.matchId, "host", {
      forceMissAt: 2,
    });
    assert(last.waitingForOpponent || last.seatDone || last.done, "host should seat-done");
    assert(last.streak === 2, `host streak expected 2 got ${last.streak}`);
    assert(typeof last.score === "number" && last.score === 2, `host score ${last.score}`);
    report.duel.hostStreak = last.streak;
    report.duel.hostScore = last.score;
  });

  await step("duel-host-waiting", async () => {
    const st = await api(host, `/api/duel/${encodeURIComponent(report.duel.matchId)}`);
    assert(st.res.ok && st.json.ok, `host wait state: ${JSON.stringify(st.json)}`);
    assert(
      st.json.waitingForOpponent || st.json.match?.status === "WAITING",
      `expected WAITING got ${st.json.match?.status} step=${st.json.step}`,
    );
  });

  await step("duel-guest-accept", async () => {
    const body = report.duel.inviteCode
      ? { inviteCode: report.duel.inviteCode }
      : { matchId: report.duel.matchId };
    const acc = await api(guest, "/api/duel/accept", { method: "POST", body });
    assert(acc.res.ok && acc.json.ok, `accept: ${JSON.stringify(acc.json)}`);
    assert(
      Array.isArray(acc.json.questions) && acc.json.questions.length >= 5,
      `guest deck: ${acc.json.questions?.length}`,
    );
    assert(acc.json.secondsPerQuestion === 0, "guest timer should be 0");
  });

  await step("duel-guest-shorter-streak", async () => {
    const last = await playHigherSeat(guest, report.duel.matchId, "guest", {
      forceMissAt: 1,
    });
    assert(last.seatDone || last.done || last.completed, "guest should seat-done");
    assert(last.streak === 1, `guest streak expected 1 got ${last.streak}`);
    report.duel.guestStreak = last.streak;
    report.duel.guestScore = last.score;
    report.duel.completed = Boolean(last.completed);
  });

  await step("duel-completed-host-wins", async () => {
    const st = await api(host, `/api/duel/${encodeURIComponent(report.duel.matchId)}`);
    assert(st.res.ok && st.json.ok, `final state: ${JSON.stringify(st.json)}`);
    assert(
      st.json.match?.status === "COMPLETED" || st.json.step === "done" || st.json.finished,
      `not completed: status=${st.json.match?.status} step=${st.json.step}`,
    );
    const players = st.json.players || [];
    if (players.length >= 2) {
      const scores = players.map((p) => p.score);
      assert(
        Math.max(...scores) === report.duel.hostScore,
        `host should win scores=${scores.join(",")}`,
      );
    }
    report.duel.finalStatus = st.json.match?.status;
    report.duel.players = players.map((p) => ({
      seat: p.seat,
      score: p.score,
      finished: p.finished,
    }));
  });

  // Classic queue must not pick higher waiting matches
  await step("classic-queue-excludes-higher", async () => {
    // Leave a fresh higher WAITING match, then classic join should 404
    await cancelActive(host);
    await cancelActive(guest);
    const created = await api(host, "/api/duel/create", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", rule: "higher", isPrivate: false, market: "IR" },
    });
    assert(created.res.ok && created.json.ok, `open higher: ${JSON.stringify(created.json)}`);
    const mid = created.json.matchId;
    // Host miss immediately → WAITING
    await playHigherSeat(host, mid, "host-open", { forceMissAt: 0 });
    const joinClassic = await api(guest, "/api/duel/join", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", rule: "classic" },
    });
    assert(
      joinClassic.res.status === 404 || joinClassic.json.ok === false,
      `classic join should miss higher queue: ${JSON.stringify(joinClassic.json)}`,
    );
    const joinHigher = await api(guest, "/api/duel/join", {
      method: "POST",
      body: { kind: "FRIENDLY_DUEL", rule: "higher" },
    });
    assert(
      joinHigher.res.ok && joinHigher.json.ok && joinHigher.json.matchId === mid,
      `higher join: ${JSON.stringify(joinHigher.json)}`,
    );
    // Cleanup
    await cancelActive(host);
    await cancelActive(guest);
  });

  console.log("\nPASS", steps.length, "steps");
  console.log(
    JSON.stringify(
      {
        solo: {
          matchId: report.solo.matchId,
          deck: report.solo.deck,
          streak: report.solo.streak,
          score: report.solo.finalScore,
        },
        duel: {
          matchId: report.duel.matchId,
          deck: report.duel.deck,
          hostStreak: report.duel.hostStreak,
          guestStreak: report.duel.guestStreak,
          status: report.duel.finalStatus,
          players: report.duel.players,
        },
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("\nFAIL", err.message || err);
  process.exit(1);
});
