#!/usr/bin/env node
/**
 * Tactical duel smoke: host create → pick → answers → guest mirror →
 * alternating picks through rounds. OTP 123456.
 *
 * FULL=1 also finishes all 6 rounds and asserts mission bumps.
 * RANKED=1 creates RANKED_DUEL (public queue); guest joins via /api/duel/join.
 *   FULL=1 RANKED=1 asserts Elo delta after human–human finish.
 * BOT=1 (with RANKED=1) fills seat via /api/duel/fill-bot and asserts no Elo.
 * Requires `npm run dev`.
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const HOST = process.env.PHONE || "09123456789";
const GUEST = process.env.PHONE2 || "09121112233";
const OTP = process.env.OTP || "123456";
const FULL = process.env.FULL === "1" || process.env.FULL === "true";
const RANKED = process.env.RANKED === "1" || process.env.RANKED === "true";
const BOT = process.env.BOT === "1" || process.env.BOT === "true";
const ROUNDS = 6;
const KIND = RANKED ? "RANKED_DUEL" : "FRIENDLY_DUEL";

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

async function pickFirstOffer(jar, matchId) {
  const play = await api(jar, `/api/duel/${encodeURIComponent(matchId)}`);
  assert(play.res.ok && play.json.ok, `state: ${JSON.stringify(play.json)}`);
  assert(play.json.step === "pick", `expected pick, got ${play.json.step}`);
  const offers = play.json.offers || play.json.tactical?.offers || [];
  assert(offers.length >= 3, `offers ${offers.length}`);
  const categoryId = offers[0].id;
  const picked = await api(jar, "/api/duel/tactical/pick", {
    method: "POST",
    body: { matchId, categoryId },
  });
  assert(picked.res.ok && picked.json.ok, `pick: ${JSON.stringify(picked.json)}`);
  assert(
    Array.isArray(picked.json.questions) && picked.json.questions.length === 5,
    `pick questions ${picked.json.questions?.length}`,
  );
  return { categoryId, questions: picked.json.questions };
}

async function answerCurrentRound(jar, matchId, label) {
  let last = null;
  for (let i = 0; i < 8; i++) {
    const play = await api(jar, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok, `${label} state: ${JSON.stringify(play.json)}`);
    if (play.json.step && play.json.step !== "play") {
      last = play.json;
      break;
    }
    if (play.json.waitingForOpponent || play.json.finished) {
      last = play.json;
      break;
    }
    const qs = play.json.questions || [];
    const idx =
      typeof play.json.nextIndex === "number"
        ? play.json.nextIndex
        : qs.findIndex((_, n) => {
            const turn = (play.json.myTurns || []).find(
              (t) => t.questionIndex === (qs[n]?.index ?? qs[n]?.serverIndex ?? n),
            );
            return !turn?.answeredAt;
          });
    assert(idx >= 0, `${label} no nextIndex i=${i} step=${play.json.step}`);
    const q = qs[idx] || qs[0];
    const questionIndex = typeof q?.index === "number" ? q.index : idx;
    const ans = await api(jar, "/api/duel/answer", {
      method: "POST",
      body: { matchId, questionIndex, selectedKey: "A", timeMs: 1200 },
    });
    assert(ans.res.ok && ans.json.ok !== false, `${label} answer ${i}: ${JSON.stringify(ans.json)}`);
    last = ans.json;
    if (
      ans.json.seatDone ||
      ans.json.nextStep === "wait" ||
      ans.json.nextStep === "pick" ||
      ans.json.nextStep === "done"
    ) {
      break;
    }
  }
  assert(last, `${label} no answers`);
  return last;
}

function missionProgress(payload, code) {
  const daily = payload.daily || payload.missions?.daily || [];
  const weekly = payload.weekly || payload.missions?.weekly || [];
  const hit = [...daily, ...weekly].find((m) => m.code === code);
  return hit ? { progress: hit.progress ?? 0, done: Boolean(hit.done || hit.completed) } : null;
}

async function readMissions(jar) {
  const { res, json } = await api(jar, "/api/missions");
  assert(res.ok && json.ok !== false, `missions: ${JSON.stringify(json)}`);
  return json;
}

async function playRoundPair(host, guest, matchId, roundIndex) {
  const pickerIsHost = roundIndex % 2 === 0;
  const picker = pickerIsHost ? host : guest;
  const mirror = pickerIsHost ? guest : host;
  const pickerLabel = pickerIsHost ? "host" : "guest";
  const mirrorLabel = pickerIsHost ? "guest" : "host";
  const lastRound = roundIndex >= ROUNDS - 1;

  await step(`${pickerLabel}-pick-r${roundIndex}`, async () => {
    await pickFirstOffer(picker, matchId);
  });

  await step(`${pickerLabel}-play-r${roundIndex}`, async () => {
    const last = await answerCurrentRound(picker, matchId, `${pickerLabel}-r${roundIndex}`);
    assert(
      last.nextStep === "wait" || last.waitingForOpponent,
      `${pickerLabel} r${roundIndex} next ${last.nextStep}`,
    );
  });

  await step(`${mirrorLabel}-play-r${roundIndex}`, async () => {
    const play = await api(mirror, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok, `${mirrorLabel} r${roundIndex} state ${JSON.stringify(play.json)}`);
    assert(
      play.json.step === "play" || play.json.canPlay,
      `${mirrorLabel} should play r${roundIndex} (${play.json.step})`,
    );
    const last = await answerCurrentRound(mirror, matchId, `${mirrorLabel}-r${roundIndex}`);
    if (lastRound) {
      assert(
        last.nextStep === "done" || last.completed === true || last.finished === true,
        `${mirrorLabel} r${roundIndex} expected done got ${last.nextStep}`,
      );
    } else {
      assert(last.nextStep === "pick", `${mirrorLabel} r${roundIndex} next ${last.nextStep}`);
    }
  });
}

async function main() {
  if (BOT && !RANKED) {
    throw new Error("BOT=1 requires RANKED=1 (ranked tactical bot fallback)");
  }

  const modeLabel = [
    RANKED ? "RANKED" : "FRIENDLY",
    BOT ? "BOT" : "HUMAN",
    FULL ? "FULL-6" : "partial-2",
  ].join("+");

  console.log(`smoke-tactical → ${BASE} host=${HOST} guest=${GUEST} mode=${modeLabel}`);
  const host = makeJar();
  const guest = makeJar();

  await step("login-host", () => login(host, HOST));
  await step("login-guest", () => login(guest, GUEST));
  await step("clear-host", () => cancelActive(host));
  await step("clear-guest", () => cancelActive(guest));

  let missionsBefore = null;
  if (FULL && !BOT) {
    await step("missions-snapshot", async () => {
      missionsBefore = await readMissions(host);
    });
  }

  let matchId = "";
  let inviteCode = "";

  await step("create-tactical", async () => {
    const { res, json } = await api(host, "/api/duel/create", {
      method: "POST",
      body: {
        kind: KIND,
        rule: "tactical",
        market: "IR",
        locale: "fa",
        isPrivate: RANKED ? false : true,
      },
    });
    assert(res.ok && json.ok && json.matchId, `create: ${JSON.stringify(json)}`);
    assert(json.step === "pick", `create step ${json.step}`);
    assert(json.kind === KIND || json.ranked === RANKED, `kind ${json.kind}`);
    if (RANKED) assert(json.isPrivate === false, "ranked must be public");
    assert(Array.isArray(json.offers) && json.offers.length >= 3, "offers");
    matchId = json.matchId;
    inviteCode = json.inviteCode;
  });

  await step("host-pick-r0", async () => {
    const { questions } = await pickFirstOffer(host, matchId);
    assert(questions.length === 5, "r0 questions");
  });

  let hostR0 = null;
  await step("host-play-r0", async () => {
    hostR0 = await answerCurrentRound(host, matchId, "host-r0");
    assert(hostR0.nextStep === "wait" || hostR0.waitingForOpponent, `host next ${hostR0.nextStep}`);
  });

  await step("waiting-state", async () => {
    const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok, `wait state ${JSON.stringify(play.json)}`);
    const status = play.json.match?.status || play.json.status;
    assert(status === "WAITING" || play.json.step === "wait", `expected WAITING got ${status}`);
    if (RANKED) {
      assert(typeof play.json.botEtaSeconds === "number", "ranked botEtaSeconds");
      assert(play.json.match?.isBotMatch !== true, "pre-fill must not be bot");
    }
  });

  if (BOT) {
    await step("fill-bot", async () => {
      const { res, json } = await api(host, "/api/duel/fill-bot", {
        method: "POST",
        body: { matchId },
      });
      assert(res.ok && json.ok, `fill-bot: ${JSON.stringify(json)}`);
      assert(json.isBotMatch === true || json.continued !== undefined, "fill-bot payload");
    });

    await step("bot-opponent-persona", async () => {
      const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
      assert(play.res.ok && play.json.ok, `bot state ${JSON.stringify(play.json)}`);
      assert(play.json.match?.isBotMatch === true, "isBotMatch");
      const opp = (play.json.players || []).find((p) => !p.isYou);
      assert(opp, "opp missing");
      assert(opp.isBot === true, "opp isBot");
      const label = opp.displayName || opp.name || "";
      assert(typeof label === "string" && label.length > 0, "persona name");
      assert(!/بات|bot/i.test(label), `inconspicuous name leaked: ${label}`);
      console.log(`  opp persona «${label}»`);
    });

    await step("bot-no-elo-yet", async () => {
      const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
      assert(play.json.elo == null, `bot match must not expose elo mid-game: ${JSON.stringify(play.json.elo)}`);
    });

    await step("cancel-bot-match", async () => {
      await api(host, "/api/duel/cancel", {
        method: "POST",
        body: { matchId, action: "CANCEL" },
      });
    });

    console.log(`\nPASS ${steps.length} steps match=${matchId} mode=${modeLabel} (bot fallback, Elo skipped)`);
    return;
  }

  await step(RANKED ? "guest-join-queue" : "guest-accept", async () => {
    if (RANKED) {
      const { res, json } = await api(guest, "/api/duel/join", {
        method: "POST",
        body: { kind: "RANKED_DUEL", rule: "tactical" },
      });
      assert(res.ok && json.ok && json.matchId === matchId, `join: ${JSON.stringify(json)}`);
      assert(json.step === "play", `guest step ${json.step}`);
      assert(Array.isArray(json.questions) && json.questions.length === 5, "guest deck");
    } else {
      const { res, json } = await api(guest, "/api/duel/accept", {
        method: "POST",
        body: { inviteCode },
      });
      assert(res.ok && json.ok && json.matchId === matchId, `accept: ${JSON.stringify(json)}`);
      assert(json.step === "play", `guest step ${json.step}`);
      assert(Array.isArray(json.questions) && json.questions.length === 5, "guest deck");
    }
  });

  let guestR0 = null;
  await step("guest-play-r0", async () => {
    guestR0 = await answerCurrentRound(guest, matchId, "guest-r0");
    assert(guestR0.nextStep === "pick", `guest next ${guestR0.nextStep}`);
    assert(typeof guestR0.roundCall === "string" || guestR0.roundCall === null, "roundCall");
    assert(Array.isArray(guestR0.offers) && guestR0.offers.length >= 3, "guest offers r1");
  });

  await step("guest-pick-r1", async () => {
    const play = await api(guest, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.json.step === "pick", `guest pick state ${play.json.step}`);
    const offers = play.json.offers || [];
    assert(offers.length >= 3, "r1 offers");
    const picked = await api(guest, "/api/duel/tactical/pick", {
      method: "POST",
      body: { matchId, categoryId: offers[0].id },
    });
    assert(picked.res.ok && picked.json.ok, `guest pick: ${JSON.stringify(picked.json)}`);
  });

  await step("guest-play-r1", async () => {
    const last = await answerCurrentRound(guest, matchId, "guest-r1");
    assert(last.nextStep === "wait" || last.waitingForOpponent, `guest r1 next ${last.nextStep}`);
  });

  await step("host-play-r1", async () => {
    const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.res.ok && play.json.ok, `host r1 state ${JSON.stringify(play.json)}`);
    assert(play.json.step === "play" || play.json.canPlay, `host should play r1 (${play.json.step})`);
    const last = await answerCurrentRound(host, matchId, "host-r1");
    assert(last.nextStep === "pick", `host r1 next ${last.nextStep}`);
    assert(typeof last.myGoals === "number", "myGoals");
    assert(typeof last.oppGoals === "number", "oppGoals");
  });

  await step("scoreboard-sane", async () => {
    const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
    assert(play.json.step === "pick", `host pick r2 ${play.json.step}`);
    const you = play.json.players?.find((p) => p.isYou);
    const opp = play.json.players?.find((p) => !p.isYou);
    assert(you && typeof you.score === "number", "you score");
    assert(opp && typeof opp.score === "number", "opp score");
    assert(opp.isBot !== true, "human opp expected");
    assert(you.score + opp.score <= 2, `goals too high ${you.score}-${opp.score}`);
    assert((play.json.offers || []).length >= 3, "r2 offers");
  });

  if (!RANKED) {
    await step("join-queue-isolated", async () => {
      const open = await api(guest, "/api/duel/join", {
        method: "POST",
        body: { kind: "FRIENDLY_DUEL", rule: "classic" },
      });
      if (open.res.ok && open.json.matchId === matchId) {
        throw new Error("tactical private leaked into classic open join");
      }
    });
  } else {
    await step("mine-href-kind", async () => {
      const mine = await api(host, "/api/duel/mine");
      const item = (mine.json.items || []).find((d) => d.matchId === matchId);
      assert(item, "match missing from mine");
      assert(item.kind === "RANKED_DUEL", `mine kind ${item.kind}`);
      assert(
        String(item.ruleVersion || "").startsWith("tactical"),
        `mine rule ${item.ruleVersion}`,
      );
    });
  }

  if (FULL) {
    for (let roundIndex = 2; roundIndex < ROUNDS; roundIndex++) {
      await playRoundPair(host, guest, matchId, roundIndex);
    }

    await step("match-completed", async () => {
      const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
      assert(play.res.ok && play.json.ok, `final state ${JSON.stringify(play.json)}`);
      const status = play.json.match?.status || play.json.status;
      assert(
        play.json.finished ||
          play.json.step === "done" ||
          status === "COMPLETED" ||
          play.json.matchStatus === "COMPLETED",
        `expected completed got step=${play.json.step} status=${status}`,
      );
    });

    if (RANKED) {
      await step("elo-human-pair", async () => {
        const play = await api(host, `/api/duel/${encodeURIComponent(matchId)}`);
        assert(play.json.elo, `ranked human finish must return elo: ${JSON.stringify(play.json.elo)}`);
        assert(typeof play.json.elo.delta === "number", "elo.delta");
        assert(typeof play.json.elo.before === "number", "elo.before");
        assert(typeof play.json.elo.after === "number", "elo.after");
        assert(play.json.match?.isBotMatch !== true, "human match must not be bot");
        console.log(
          `  elo ${play.json.elo.before} → ${play.json.elo.after} (Δ${play.json.elo.delta})`,
        );
      });
    }

    await step("missions-bumped", async () => {
      const after = await readMissions(host);
      const beforeWeekly = missionProgress(missionsBefore, "weekly_tactical_3");
      const afterWeekly = missionProgress(after, "weekly_tactical_3");
      assert(afterWeekly, "weekly_tactical_3 missing after");
      const beforeProg = beforeWeekly?.progress ?? 0;
      assert(
        afterWeekly.progress > beforeProg || afterWeekly.done,
        `weekly_tactical_3 did not bump (${beforeProg}→${afterWeekly.progress})`,
      );

      const tacticalDaily = missionProgress(after, "daily_tactical_1");
      assert(tacticalDaily, "daily_tactical_1 missing");
      assert(
        tacticalDaily.progress >= 1 || tacticalDaily.done,
        `daily_tactical_1 progress=${tacticalDaily.progress}`,
      );

      const cat = missionProgress(after, "daily_category_correct_8");
      assert(cat, "daily_category_correct_8 missing");
      console.log(
        `  missions weekly_tactical ${beforeProg}→${afterWeekly.progress} daily_tactical=${tacticalDaily.progress} category_correct=${cat.progress}`,
      );
    });
  }

  console.log(
    `\nPASS ${steps.length} steps match=${matchId} code=${inviteCode} hostR0=${hostR0?.nextStep} guestR0=${guestR0?.nextStep} mode=${modeLabel}`,
  );
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
