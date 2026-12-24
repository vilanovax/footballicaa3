import { MatchKind, MatchStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  duelSeatRewards,
  loadBalanceConfig,
  pairEloK,
  rankedFanForOutcome,
  type BalanceConfig,
  type RewardBundle,
} from "@/lib/balance";
import { resolveDuelEconomyFlags } from "@/lib/reward-policy";
import { storeSeatRewards } from "@/lib/match-rewards";
import {
  isBotTierId,
  pickBotTierKnobs,
  selectBotTier,
  simulateBotAnswers,
  type BotTierId,
} from "@/lib/bot-tiers";
import { resolveAvatarKey } from "@/lib/avatars";
import { pickActiveBotPersona, resolveBotLabel } from "@/lib/bot-persona";
import { getGameConfig } from "@/lib/game-config";
import { attachGridHandIfEnabled, loadGridPublic, openPendingGridHand, skipPendingGridHand } from "@/lib/grid/hand";
import { applyEloPair } from "@/lib/elo";
import { bumpMissions, syncUserLevel } from "@/lib/missions";
import {
  findPlayableQuestions,
  parseLocale,
  parseMarket,
  pickRandom,
  poolTakeFor,
  toClientQuestion,
  type ContentMarket,
  type PlayableQuestion,
} from "@/lib/content";
import {
  HIGHER_RULE,
  higherValuesFromPayload,
  isHigherSuddenRule,
  SOLO_MODE_META,
} from "@/lib/modes";
import {
  ACTIVE_DUEL_STATUSES,
  assertTransition,
  canUseBot,
  isDuelKind,
  maxActiveDuelsForLevel,
  nextStatus,
} from "./transitions";
import { invalidateMyDuelsCache, myDuelsCache } from "./cache";
import {
  acceptTacticalInvite,
  advanceDueTacticalBots,
  getTacticalPlayState,
  isTacticalRule,
  runTacticalBotFill,
  submitTacticalAnswer,
  TACTICAL_RULE,
} from "./tactical";
import {
  bumpCategoryRivalAttempt,
  categoryRivalMissionEvents,
  getCategoryRivalPickState,
  isCategoryRivalRule,
  loadCategoryRivalMeta,
  CATEGORY_RIVAL_RULE,
} from "./category-rival";
import { isMysteryRule } from "@/lib/mystery/types";
import {
  acceptMysteryDuel,
  fillMysteryBot,
} from "@/lib/mystery/duel";

const MAINT_INTERVAL_MS = 15_000;
let lastMaintAt = 0;
let maintInflight: Promise<void> | null = null;

type MyDuelsPayload = {
  activeDuels: number;
  maxDuels: number;
  freeSlots: number;
  items: {
    matchId: string;
    kind: string;
    status: string;
    ruleVersion: string;
    seat: number;
    finished: boolean;
    yourTurn: boolean;
    waiting: boolean;
    opponentName: string;
    opponentAvatarKey: string | null;
    deadlineAt: Date | null;
    hoursLeft: number;
    timeLeftLabel: string;
  }[];
};
export { invalidateMyDuelsCache };

const Q_COUNT = 10;
const KEYS = new Set(["A", "B", "C", "D"]);
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function normalizeInviteCode(raw: string) {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function randomInviteCode(len = 6) {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)]!;
  }
  return out;
}

async function allocateInviteCode(tx?: typeof prisma) {
  const db = tx ?? prisma;
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = randomInviteCode(6);
    const hit = await db.match.findUnique({
      where: { inviteCode: code },
      select: { id: true },
    });
    if (!hit) return code;
  }
  throw Object.assign(new Error("ساخت کد دعوت ناموفق"), { status: 500 });
}

async function countCompletedRanked(userId: string, tx: Prisma.TransactionClient = prisma) {
  return tx.matchPlayer.count({
    where: {
      userId,
      isBot: false,
      finished: true,
      match: { kind: "RANKED_DUEL", status: "COMPLETED" },
    },
  });
}

type DuelSeat = {
  id: string;
  userId: string | null;
  isBot: boolean;
  seat: number;
  score: number;
};

/** Close a classic duel once both question decks (and any grid hand) are done. Idempotent. */
export async function finalizeClassicDuel(matchId: string, actorUserId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { players: true },
  });
  if (!match || match.status === "COMPLETED" || match.status === "EXPIRED" || match.status === "CANCELLED") {
    return match?.status === "COMPLETED";
  }
  const settled = await prisma.$transaction((tx) =>
    finalizeClassicDuelTx(tx, {
      matchId,
      kind: match.kind,
      actorUserId,
      players: match.players,
    }),
  );
  if (settled.completed) {
    const { recordClassicDuelCategoryStats } = await import("@/lib/category-stats");
    await recordClassicDuelCategoryStats(matchId, match.ruleVersion);
    await bumpClassicDuelMissions(matchId, match.kind);
    const { recordProductEvent } = await import("@/lib/product-events");
    await recordProductEvent({
      name: "duel_complete",
      userId: actorUserId,
      matchId,
      props: { source: "classic", kind: match.kind, ruleVersion: match.ruleVersion },
    });
  }
  return settled.completed;
}

async function bumpClassicDuelMissions(matchId: string, kind: MatchKind) {
  const players = await prisma.matchPlayer.findMany({ where: { matchId } });
  const ranked = kind === "RANKED_DUEL";
  const humans = players.filter((p) => p.userId && !p.isBot);
  const topScore = Math.max(...humans.map((p) => p.score), 0);
  for (const p of humans) {
    if (!p.userId) continue;
    const correct = await prisma.matchTurn.count({
      where: { matchId, seat: p.seat, isCorrect: true },
    });
    const won = ranked && p.score === topScore && humans.some((o) => o.score < topScore);
    await bumpMissions(p.userId, {
      classicMatch: 0,
      rankedMatch: ranked ? 1 : 0,
      rankedWin: won ? 1 : 0,
      duelMatch: 1,
      correctAnswers: correct,
    });
    await syncUserLevel(p.userId);
    const { markFirstOfficialMatch } = await import("@/lib/onboarding");
    await markFirstOfficialMatch({
      userId: p.userId,
      matchKind: ranked ? "RANKED_DUEL" : "FRIENDLY_DUEL",
    });
  }
}

async function finalizeClassicDuelTx(
  tx: Prisma.TransactionClient,
  opts: {
    matchId: string;
    kind: MatchKind;
    actorUserId: string;
    players: DuelSeat[];
  },
) {
  const completedUpdate = await tx.match.updateMany({
    where: { id: opts.matchId, status: { in: ["PLAYING", "YOUR_TURN", "WAITING"] } },
    data: { status: "COMPLETED" },
  });
  if (completedUpdate.count !== 1) {
    return {
      completed: false as const,
      matchStatus: "COMPLETED" as MatchStatus,
      rewards: null as RewardBundle | null,
      elo: null as {
        before: number;
        delta: number;
        after: number;
        opponentBefore: number;
        opponentDelta: number;
      } | null,
    };
  }

  const balance: BalanceConfig = await loadBalanceConfig();
  const ranked = opts.kind === "RANKED_DUEL";
  const matchRow = await tx.match.findUnique({
    where: { id: opts.matchId },
    select: { isPrivate: true },
  });
  const isPrivate = matchRow?.isPrivate === true;
  const players = await tx.matchPlayer.findMany({ where: { matchId: opts.matchId } });
  let rewards: RewardBundle | null = null;
  let elo: {
    before: number;
    delta: number;
    after: number;
    opponentBefore: number;
    opponentDelta: number;
  } | null = null;

  for (const p of players) {
    if (!p.userId || p.isBot) continue;
    const seatCorrect = await tx.matchTurn.count({
      where: { matchId: opts.matchId, seat: p.seat, isCorrect: true },
    });
    const flags = await resolveDuelEconomyFlags({
      userId: p.userId,
      kind: opts.kind,
      isPrivate,
      cfg: balance,
      db: tx,
    });
    const seatRewards = duelSeatRewards(seatCorrect, balance, flags);
    if (p.userId === opts.actorUserId) rewards = seatRewards;
    await tx.user.update({
      where: { id: p.userId },
      data: {
        xp: { increment: seatRewards.xp },
        coin: { increment: seatRewards.coin },
        money: { increment: seatRewards.money },
      },
    });
    await storeSeatRewards(tx, p.id, seatRewards);
  }

  if (ranked) {
    const humans = players.filter((p) => p.userId && !p.isBot);
    if (humans.length === 2) {
      const a = humans[0]!;
      const b = humans[1]!;
      const users = await tx.user.findMany({
        where: { id: { in: [a.userId!, b.userId!] } },
        select: { id: true, ratingClassic: true },
      });
      const ratingA = users.find((u) => u.id === a.userId)?.ratingClassic ?? 1000;
      const ratingB = users.find((u) => u.id === b.userId)?.ratingClassic ?? 1000;
      const gamesA = await countCompletedRanked(a.userId!, tx);
      const gamesB = await countCompletedRanked(b.userId!, tx);
      const k = pairEloK(Math.max(0, gamesA - 1), Math.max(0, gamesB - 1), balance);
      const pair = applyEloPair({
        ratingA,
        ratingB,
        scoreA: a.score,
        scoreB: b.score,
        k,
      });
      await tx.user.update({
        where: { id: a.userId! },
        data: {
          ratingClassic: pair.afterA,
          fan: { increment: rankedFanForOutcome(pair.outcomeA, balance) },
        },
      });
      await tx.user.update({
        where: { id: b.userId! },
        data: {
          ratingClassic: pair.afterB,
          fan: {
            increment: rankedFanForOutcome((1 - pair.outcomeA) as 0 | 0.5 | 1, balance),
          },
        },
      });
      const fanA = rankedFanForOutcome(pair.outcomeA, balance);
      const fanB = rankedFanForOutcome((1 - pair.outcomeA) as 0 | 0.5 | 1, balance);
      await tx.matchPlayer.update({
        where: { id: a.id },
        data: { ratingBefore: ratingA, ratingDelta: pair.deltaA, rewardFan: fanA },
      });
      await tx.matchPlayer.update({
        where: { id: b.id },
        data: { ratingBefore: ratingB, ratingDelta: pair.deltaB, rewardFan: fanB },
      });
      if (a.userId === opts.actorUserId && rewards) rewards = { ...rewards, fan: fanA };
      if (b.userId === opts.actorUserId && rewards) rewards = { ...rewards, fan: fanB };
      if (a.userId === opts.actorUserId) {
        elo = {
          before: ratingA,
          delta: pair.deltaA,
          after: pair.afterA,
          opponentBefore: ratingB,
          opponentDelta: pair.deltaB,
        };
      } else {
        elo = {
          before: ratingB,
          delta: pair.deltaB,
          after: pair.afterB,
          opponentBefore: ratingA,
          opponentDelta: pair.deltaA,
        };
      }
    }
  }

  return { completed: true as const, matchStatus: "COMPLETED" as MatchStatus, rewards, elo };
}

export type ClientQuestion = {
  index: number;
  id: string;
  prompt: string;
  category: string;
  options: { key: string; text: string }[];
  template?: string;
  difficulty?: string;
  payload?: unknown;
};

function toClientQuestions(rows: PlayableQuestion[]): ClientQuestion[] {
  return rows.map((q, index) => {
    const client = toClientQuestion(q, index);
    return {
      index: client.index,
      id: client.id,
      prompt: client.prompt,
      category: client.category,
      options: client.options,
      template: client.template,
      difficulty: client.difficulty,
      payload: client.payload,
    };
  });
}

async function loadQuestionsByIds(ids: string[]): Promise<PlayableQuestion[]> {
  const unique = [...new Set(ids)];
  const rows = await prisma.question.findMany({
    where: { id: { in: unique } },
    select: {
      id: true,
      key: true,
      promptFa: true,
      optionA: true,
      optionB: true,
      optionC: true,
      optionD: true,
      difficulty: true,
      template: true,
      payload: true,
      correctKey: true,
      categories: {
        select: {
          category: {
            select: { slug: true, titleFa: true, scope: true, sortOrder: true },
          },
        },
        orderBy: { category: { sortOrder: "asc" } },
      },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) throw Object.assign(new Error("بانک سؤال ناقص"), { status: 500 });
    return row;
  });
}

export async function countActiveDuels(userId: string) {
  // Include WAITING hosts (finished seat but match still open under 24h).
  return prisma.matchPlayer.count({
    where: {
      userId,
      match: {
        kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
        status: { in: [...ACTIVE_DUEL_STATUSES] },
      },
    },
  });
}

export async function loadGameConfig() {
  return getGameConfig();
}

/**
 * Throttled background duel housekeeping (expire + friendly bots).
 * Fire-and-forget so read paths like /api/duel/mine stay fast.
 */
export function scheduleDuelMaintenance(opts?: { force?: boolean }) {
  const now = Date.now();
  if (!opts?.force && (maintInflight || now - lastMaintAt < MAINT_INTERVAL_MS)) {
    return;
  }
  lastMaintAt = now;
  maintInflight = (async () => {
    try {
      await expireOverdueDuels(20);
      await processDueFriendlyBots(10);
      const { scheduleWeeklyPodiumSettle } = await import("@/lib/weekly-podium");
      scheduleWeeklyPodiumSettle();
    } catch {
      /* best-effort */
    } finally {
      maintInflight = null;
    }
  })();
}

/**
 * GDD: first player starts and plays the full attempt.
 * Creates PLAYING match + seat-0 turns with a shared question deck.
 * rule=higher → same shared chain, sudden-death streak scoring (higher-v1).
 */
export async function createDuelInvite(opts: {
  hostUserId: string;
  hostLevel: number;
  kind: MatchKind;
  market?: ContentMarket;
  locale?: string;
  /** Private/custom: short invite code; no open queue / no auto-bot. */
  isPrivate?: boolean;
  /** classic 10Q MCQ (default) or higher/lower sudden-death chain. */
  rule?: "classic" | "higher";
}) {
  if (!isDuelKind(opts.kind)) {
    throw Object.assign(new Error("نوع مچ دوئل نیست"), { status: 400 });
  }

  invalidateMyDuelsCache(opts.hostUserId);
  const config = await loadGameConfig();
  const higher = opts.rule === "higher";
  if (higher && !config.higherLowerEnabled) {
    throw Object.assign(new Error("مود بیشتر یا کمتر الان خاموش است"), { status: 403 });
  }
  const cap = maxActiveDuelsForLevel(opts.hostLevel, config);
  const active = await countActiveDuels(opts.hostUserId);
  if (active >= cap) {
    throw Object.assign(new Error(`سقف دوئل فعال (${cap}) پر است`), { status: 400 });
  }

  void canUseBot(opts.kind, config.rankedBotEnabled);

  const privateMatch = opts.isPrivate === true;
  if (privateMatch && opts.kind === "RANKED_DUEL") {
    throw Object.assign(new Error("رنکد خصوصی نیست — دوستانه را انتخاب کن"), { status: 400 });
  }

  const market = parseMarket(opts.market);
  const locale = parseLocale(opts.locale ?? "fa");
  const higherMeta = SOLO_MODE_META.higher;
  const questionCount = higher ? higherMeta.questionCount : Q_COUNT;
  const minNeeded = higher ? Math.min(higherMeta.minPool, questionCount) : Q_COUNT;
  const pool = await findPlayableQuestions({
    market,
    locale,
    template: higher ? higherMeta.template : undefined,
    take: poolTakeFor(questionCount),
  });
  if (pool.length < minNeeded) {
    throw Object.assign(
      new Error(`استخر سؤال کافی نیست (${pool.length}/${minNeeded})`),
      { status: 400 },
    );
  }
  const count = Math.min(questionCount, pool.length);
  const picked = pickRandom(pool, count);

  const deadlineHours = config.secondPlayerDeadlineHours;
  const deadlineAt = new Date(Date.now() + deadlineHours * 60 * 60 * 1000);
  const playing = nextStatus("CREATED", { type: "START_PLAYING" });
  const inviteCode = await allocateInviteCode();

  const match = await prisma.match.create({
    data: {
      kind: opts.kind,
      status: playing,
      ruleVersion: higher ? HIGHER_RULE : "classic-v1",
      questionCount: count,
      deadlineAt,
      isBotMatch: false,
      isPrivate: privateMatch,
      inviteCode,
      players: {
        create: {
          userId: opts.hostUserId,
          seat: 0,
          isBot: false,
        },
      },
      turns: {
        create: picked.map((q, index) => ({
          seat: 0,
          questionIndex: index,
          questionId: q.id,
        })),
      },
    },
    include: { players: true },
  });

  if (!higher) {
    await attachGridHandIfEnabled({ matchId: match.id, locale });
  }

  return {
    match,
    deadlineHours,
    market,
    locale,
    seat: 0,
    inviteCode: match.inviteCode,
    isPrivate: match.isPrivate,
    ruleVersion: match.ruleVersion,
    questionCount: count,
    questions: toClientQuestions(picked),
    secondsPerQuestion: higher ? 0 : 15,
  };
}

/**
 * Guest joins only after host finished (status WAITING).
 * Clones host questionIds onto seat 1.
 */
export async function acceptDuelInvite(opts: {
  matchId: string;
  guestUserId: string;
  guestLevel: number;
}) {
  invalidateMyDuelsCache(opts.guestUserId);
  const config = await loadGameConfig();
  const cap = maxActiveDuelsForLevel(opts.guestLevel, config);
  const active = await countActiveDuels(opts.guestUserId);
  if (active >= cap) {
    throw Object.assign(new Error(`سقف دوئل فعال (${cap}) پر است`), { status: 400 });
  }

  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: true,
      turns: { where: { seat: 0 }, orderBy: { questionIndex: "asc" } },
    },
  });

  if (!match || !isDuelKind(match.kind)) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }
  if (isTacticalRule(match.ruleVersion)) {
    return acceptTacticalInvite(opts);
  }
  if (isMysteryRule(match.ruleVersion)) {
    return acceptMysteryDuel(opts);
  }
  if (match.status !== "WAITING") {
    throw Object.assign(
      new Error(
        match.status === "PLAYING" || match.status === "YOUR_TURN"
          ? "اول باید نفر اول تمام کند"
          : "این دعوت قابل پذیرش نیست",
      ),
      { status: 400 },
    );
  }
  if (match.deadlineAt && match.deadlineAt.getTime() < Date.now()) {
    await expireMatch(match.id, match.status);
    throw Object.assign(new Error("مهلت دعوت تمام شده"), { status: 410 });
  }
  if (match.players.some((p) => p.userId === opts.guestUserId)) {
    throw Object.assign(new Error("خودت عضو این دوئل هستی"), { status: 400 });
  }
  if (match.players.length >= 2) {
    throw Object.assign(new Error("جای خالی نیست"), { status: 409 });
  }

  const host = match.players.find((p) => p.seat === 0);
  if (!host?.finished) {
    throw Object.assign(new Error("نفر اول هنوز تمام نکرده"), { status: 400 });
  }
  if (match.turns.length < match.questionCount) {
    throw Object.assign(new Error("دک سؤال میزبان ناقص است"), { status: 500 });
  }

  const questionIds = match.turns.map((t) => t.questionId);
  const playable = await loadQuestionsByIds(questionIds);
  const playing = nextStatus(match.status, { type: "ACCEPT" });

  await prisma.$transaction(async (tx) => {
    await tx.matchPlayer.create({
      data: {
        matchId: match.id,
        userId: opts.guestUserId,
        seat: 1,
        isBot: false,
      },
    });

    await tx.matchTurn.createMany({
      data: questionIds.map((questionId, index) => ({
        matchId: match.id,
        seat: 1,
        questionIndex: index,
        questionId,
      })),
    });

    const statusUpdate = await tx.match.updateMany({
      where: { id: match.id, status: "WAITING" },
      data: { status: playing },
    });
    if (statusUpdate.count === 0) {
      throw Object.assign(new Error("وضعیت دوئل عوض شد"), { status: 409 });
    }
  });

  const higher = isHigherSuddenRule(match.ruleVersion);
  return {
    matchId: match.id,
    kind: match.kind,
    status: playing as MatchStatus,
    seat: 1,
    ruleVersion: match.ruleVersion,
    questionCount: match.questionCount,
    questions: toClientQuestions(playable),
    secondsPerQuestion: higher ? 0 : 15,
  };
}

export async function declineOrCancelDuel(opts: {
  matchId: string;
  userId: string;
  action: "DECLINE" | "CANCEL";
}) {
  invalidateMyDuelsCache(opts.userId);
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: { players: true },
  });
  if (!match || !isDuelKind(match.kind)) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }

  const membership = match.players.find((p) => p.userId === opts.userId);
  if (!membership) {
    throw Object.assign(new Error("دسترسی نداری"), { status: 403 });
  }

  const event = opts.action === "DECLINE" ? ({ type: "DECLINE" } as const) : ({ type: "CANCEL" } as const);
  const target = nextStatus(match.status, event);
  assertTransition(match.status, target);

  const updated = await prisma.match.updateMany({
    where: {
      id: match.id,
      status: { in: [...ACTIVE_DUEL_STATUSES] },
    },
    data: { status: target },
  });
  if (updated.count === 0) {
    throw Object.assign(new Error("دوئل دیگر فعال نیست"), { status: 409 });
  }

  return { matchId: match.id, status: target };
}

export async function expireMatch(matchId: string, from: MatchStatus) {
  const target = nextStatus(from, { type: "EXPIRE" });
  await prisma.match.updateMany({
    where: { id: matchId, status: from },
    data: { status: target },
  });
  return target;
}

export async function expireOverdueDuels(limit = 50) {
  const overdue = await prisma.match.findMany({
    where: {
      OR: [
        {
          kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
          status: { in: ["CREATED", "WAITING"] },
          deadlineAt: { lt: new Date() },
        },
        {
          ruleVersion: TACTICAL_RULE,
          status: "YOUR_TURN",
          deadlineAt: { lt: new Date() },
        },
      ],
    },
    take: limit,
    select: { id: true, status: true },
  });

  let n = 0;
  for (const row of overdue) {
    await expireMatch(row.id, row.status);
    n += 1;
  }
  return n;
}

/** Race-safe answer for the caller's seat. Host finish → WAITING; both finish → COMPLETED. */
export async function submitDuelAnswer(opts: {
  matchId: string;
  userId: string;
  questionIndex: number;
  selectedKey: string;
  timeMs: number | null;
}) {
  const selectedKey = opts.selectedKey.toUpperCase();
  if (!KEYS.has(selectedKey) && selectedKey !== "TIMEOUT") {
    throw Object.assign(new Error("گزینه نامعتبر"), { status: 400 });
  }

  invalidateMyDuelsCache(opts.userId);
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: { players: true },
  });
  if (!match || !isDuelKind(match.kind)) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }
  if (isTacticalRule(match.ruleVersion)) {
    return submitTacticalAnswer(opts);
  }
  if (isCategoryRivalRule(match.ruleVersion)) {
    const round = await prisma.matchRound.findUnique({
      where: { matchId_index: { matchId: opts.matchId, index: 0 } },
      select: { id: true },
    });
    if (!round) {
      throw Object.assign(new Error("اول دسته را انتخاب کن"), { status: 400 });
    }
  }
  if (match.status !== "PLAYING" && match.status !== "YOUR_TURN") {
    throw Object.assign(new Error("الان نوبت پاسخ این دوئل نیست"), { status: 400 });
  }

  const me = match.players.find((p) => p.userId === opts.userId);
  if (!me) {
    throw Object.assign(new Error("دسترسی نداری"), { status: 403 });
  }
  if (me.finished) {
    throw Object.assign(new Error("تلاش تو تمام شده"), { status: 400 });
  }

  const turn = await prisma.matchTurn.findUnique({
    where: {
      matchId_seat_questionIndex: {
        matchId: opts.matchId,
        seat: me.seat,
        questionIndex: opts.questionIndex,
      },
    },
  });
  if (!turn) {
    throw Object.assign(new Error("سؤال پیدا نشد"), { status: 404 });
  }
  if (turn.answeredAt) {
    throw Object.assign(new Error("قبلاً پاسخ داده شده"), { status: 409 });
  }

  const question = await prisma.question.findUnique({
    where: { id: turn.questionId },
    select: { correctKey: true, payload: true },
  });
  if (!question) {
    throw Object.assign(new Error("بانک سؤال ناقص"), { status: 500 });
  }

  const higherSudden = isHigherSuddenRule(match.ruleVersion);
  const timedOut = selectedKey === "TIMEOUT";
  const isCorrect = !timedOut && selectedKey === question.correctKey;
  const scoreDelta = higherSudden ? (isCorrect ? 1 : 0) : isCorrect ? 100 : 0;
  const reveal = higherSudden ? higherValuesFromPayload(question.payload) : null;

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.matchTurn.updateMany({
      where: { id: turn.id, answeredAt: null },
      data: {
        selectedKey: timedOut ? null : selectedKey,
        isCorrect,
        answeredAt: new Date(),
        timeMs: opts.timeMs,
      },
    });
    if (claimed.count === 0) {
      return { conflict: true as const };
    }

    const updatedPlayer = await tx.matchPlayer.update({
      where: { id: me.id },
      data: { score: { increment: scoreDelta } },
    });

    const answeredCount = await tx.matchTurn.count({
      where: { matchId: opts.matchId, seat: me.seat, answeredAt: { not: null } },
    });
    // Higher: first miss (or deck end) closes the seat. Classic: full deck.
    const seatDone =
      (higherSudden && !isCorrect) || answeredCount >= match.questionCount;

    let matchStatus = match.status;
    let rewards: RewardBundle | null = null;
    let waitingForOpponent = false;
    let completed = false;
    let gridOpened = false;
    let elo: {
      before: number;
      delta: number;
      after: number;
      opponentBefore: number;
      opponentDelta: number;
    } | null = null;

    if (seatDone) {
      await tx.matchPlayer.update({
        where: { id: me.id },
        data: { finished: true },
      });

      const players = await tx.matchPlayer.findMany({ where: { matchId: opts.matchId } });
      const bothDone = players.length >= 2 && players.every((p) => p.finished);

      if (bothDone) {
        // No grid hand on Higher — settle streak vs streak immediately.
        const opened = higherSudden
          ? false
          : await openPendingGridHand(tx, opts.matchId, players);
        if (opened) {
          gridOpened = true;
          matchStatus = "PLAYING";
          waitingForOpponent = me.seat !== 0;
        } else {
          const settled = await finalizeClassicDuelTx(tx, {
            matchId: opts.matchId,
            kind: match.kind,
            actorUserId: opts.userId,
            players,
          });
          matchStatus = settled.matchStatus;
          completed = settled.completed;
          rewards = settled.rewards;
          elo = settled.elo;
        }
      } else {
        // Host (or one seat) done → WAITING for opponent (GDD)
        const toWaiting = nextStatus(match.status, { type: "WAIT_OPPONENT" });
        await tx.match.updateMany({
          where: { id: match.id, status: { in: ["PLAYING", "YOUR_TURN"] } },
          data: { status: toWaiting },
        });
        matchStatus = toWaiting;
        waitingForOpponent = true;
      }
    }

    return {
      conflict: false as const,
      score: updatedPlayer.score,
      seatDone,
      matchStatus,
      waitingForOpponent,
      completed,
      gridOpened,
      rewards,
      elo,
    };
  });

  if (result.conflict) {
    throw Object.assign(new Error("قبلاً پاسخ داده شده"), { status: 409 });
  }

  if (isCategoryRivalRule(match.ruleVersion) && me.userId) {
    await bumpCategoryRivalAttempt(me.userId, opts.matchId, isCorrect);
  }

  let missionsTouched: string[] = [];
  if (result.completed) {
    const { recordClassicDuelCategoryStats } = await import("@/lib/category-stats");
    await recordClassicDuelCategoryStats(opts.matchId, match.ruleVersion);
    const players = await prisma.matchPlayer.findMany({
      where: { matchId: opts.matchId },
    });
    const seatCorrect = new Map<number, number>();
    for (const p of players) {
      const n = await prisma.matchTurn.count({
        where: { matchId: opts.matchId, seat: p.seat, isCorrect: true },
      });
      seatCorrect.set(p.seat, n);
    }

    const ranked = match.kind === "RANKED_DUEL";
    const rival = isCategoryRivalRule(match.ruleVersion);
    const humans = players.filter((p) => p.userId && !p.isBot);
    const topScore = Math.max(...humans.map((p) => p.score), 0);

    for (const p of humans) {
      if (!p.userId) continue;
      const correct = seatCorrect.get(p.seat) ?? 0;
      const won = ranked && p.score === topScore && humans.some((o) => o.score < topScore);
      const categoryEvents = rival
        ? await categoryRivalMissionEvents(opts.matchId, p.seat)
        : {};
      const bumped = await bumpMissions(p.userId, {
        classicMatch: 0,
        rankedMatch: ranked ? 1 : 0,
        rankedWin: won ? 1 : 0,
        duelMatch: 1,
        correctAnswers: correct,
        ...categoryEvents,
      });
      if (p.userId === opts.userId) missionsTouched = bumped.touched;
      await syncUserLevel(p.userId);
      const { markFirstOfficialMatch } = await import("@/lib/onboarding");
      await markFirstOfficialMatch({
        userId: p.userId,
        matchKind: ranked ? "RANKED_DUEL" : "FRIENDLY_DUEL",
      });
      if (higherSudden && correct > 0) {
        await prisma.user.updateMany({
          where: { id: p.userId, higherBestStreak: { lt: correct } },
          data: { higherBestStreak: correct },
        });
      }
    }
  }

  return {
    isCorrect,
    correctKey: question.correctKey,
    score: result.score,
    seatDone: result.seatDone,
    matchStatus: result.matchStatus,
    waitingForOpponent: result.waitingForOpponent,
    completed: result.completed,
    gridOpened: result.gridOpened,
    yourGridTurn: result.gridOpened && me.seat === 0,
    rewards: result.rewards,
    elo: result.elo,
    missionsTouched,
    reveal,
    done: result.seatDone,
  };
}

export async function getDuelPlayState(opts: { matchId: string; userId: string }) {
  const head = await prisma.match.findUnique({
    where: { id: opts.matchId },
    select: { ruleVersion: true, kind: true },
  });
  if (head && isDuelKind(head.kind) && isTacticalRule(head.ruleVersion)) {
    return getTacticalPlayState(opts);
  }
  if (head && isDuelKind(head.kind) && isCategoryRivalRule(head.ruleVersion)) {
    const pick = await getCategoryRivalPickState(opts);
    if (pick) return pick;
  }

  // Friendly: auto-bot if matchmaking window elapsed
  await processDueFriendlyBots(5, opts.matchId);

  let match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: {
        orderBy: { seat: "asc" },
        include: {
          user: { select: { id: true, displayName: true, avatarKey: true, ratingClassic: true } },
          botPersona: {
            select: {
              id: true,
              displayName: true,
              avatarKey: true,
              avatarUrl: true,
              slug: true,
            },
          },
        },
      },
      turns: { orderBy: [{ seat: "asc" }, { questionIndex: "asc" }] },
    },
  });

  if (!match || !isDuelKind(match.kind)) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }

  let status = match.status;
  if (
    (status === "CREATED" || status === "WAITING") &&
    match.deadlineAt &&
    match.deadlineAt.getTime() < Date.now()
  ) {
    status = await expireMatch(match.id, match.status);
    match = (await prisma.match.findUnique({
      where: { id: opts.matchId },
      include: {
        players: {
          orderBy: { seat: "asc" },
          include: {
            user: { select: { id: true, displayName: true, avatarKey: true, ratingClassic: true } },
            botPersona: {
              select: {
                id: true,
                displayName: true,
                avatarKey: true,
                avatarUrl: true,
                slug: true,
              },
            },
          },
        },
        turns: { orderBy: [{ seat: "asc" }, { questionIndex: "asc" }] },
      },
    }))!;
  }

  // Reload if bot fill completed this match
  if (status === "WAITING" && match.kind === "FRIENDLY_DUEL") {
    const fresh = await prisma.match.findUnique({
      where: { id: opts.matchId },
      include: {
        players: {
          orderBy: { seat: "asc" },
          include: {
            user: { select: { id: true, displayName: true, avatarKey: true, ratingClassic: true } },
            botPersona: {
              select: {
                id: true,
                displayName: true,
                avatarKey: true,
                avatarUrl: true,
                slug: true,
              },
            },
          },
        },
        turns: { orderBy: [{ seat: "asc" }, { questionIndex: "asc" }] },
      },
    });
    if (fresh) {
      match = fresh;
      status = fresh.status;
    }
  }

  const me = match.players.find((p) => p.userId === opts.userId);
  if (!me) {
    throw Object.assign(new Error("دسترسی نداری"), { status: 403 });
  }

  const config = await loadGameConfig();
  const waitedSec = Math.floor((Date.now() - match.updatedAt.getTime()) / 1000);
  const botEtaSeconds =
    match.kind === "FRIENDLY_DUEL" && status === "WAITING" && !match.isPrivate
      ? Math.max(0, config.friendlyBotAfterSeconds - waitedSec)
      : null;

  const myTurns = match.turns.filter((t) => t.seat === me.seat);
  const revealScores = status === "COMPLETED";

  let questions: ClientQuestion[] = [];
  if (!me.finished && myTurns.length > 0) {
    const ids = myTurns.map((t) => t.questionId);
    const playable = await loadQuestionsByIds(ids);
    questions = toClientQuestions(playable);
  }

  const nextIndex = myTurns.find((t) => !t.answeredAt)?.questionIndex ?? null;
  const correctCount = myTurns.filter((t) => t.isCorrect).length;
  const scoredHand = await prisma.ticTacToeHand.findFirst({
    where: { matchId: match.id, status: "SCORED" },
    select: { id: true },
  });
  if (scoredHand && status !== "COMPLETED") {
    const closed = await finalizeClassicDuel(match.id, opts.userId);
    if (closed) status = "COMPLETED";
  }

  const rivalMeta = isCategoryRivalRule(match.ruleVersion)
    ? await loadCategoryRivalMeta(match.id)
    : null;

  const grid = await loadGridPublic(match.id, me.seat);
  const gridOpen = grid?.status === "OPEN";
  const gridTurn = Boolean(gridOpen && grid?.yourTurn);
  const mystery = isMysteryRule(match.ruleVersion);

  return {
    match: {
      id: match.id,
      kind: match.kind,
      status,
      ruleVersion: match.ruleVersion,
      questionCount: match.questionCount,
      deadlineAt: match.deadlineAt,
      isBotMatch: match.isBotMatch,
      isPrivate: match.isPrivate,
      inviteCode: match.inviteCode,
      createdAt: match.createdAt,
      updatedAt: match.updatedAt,
    },
    seat: me.seat,
    finished: me.finished,
    score: me.score,
    correctCount,
    nextIndex,
    canPlay: mystery
      ? !me.finished && (status === "PLAYING" || status === "YOUR_TURN")
      : gridTurn
        ? true
        : !me.finished &&
          (status === "PLAYING" || status === "YOUR_TURN") &&
          nextIndex !== null,
    waitingForOpponent: gridOpen
      ? !gridTurn
      : me.finished && status === "WAITING",
    step: mystery
      ? me.finished
        ? status === "COMPLETED"
          ? ("done" as const)
          : ("wait" as const)
        : ("play" as const)
      : gridTurn
        ? ("grid" as const)
        : gridOpen
          ? ("wait" as const)
          : me.finished
            ? status === "COMPLETED"
              ? ("done" as const)
              : ("wait" as const)
            : ("play" as const),
    // Always expose the hand while OPEN/SCORED so the arena can stay on the board
    // during the opponent's turn (instead of the join lobby).
    grid: mystery ? null : grid ?? null,
    categoryTitle: rivalMeta?.categoryTitle ?? null,
    categorySlug: rivalMeta?.categorySlug ?? null,
    friendlyBotAfterSeconds: config.friendlyBotAfterSeconds,
    botEtaSeconds,
    secondsPerQuestion: mystery || isHigherSuddenRule(match.ruleVersion) ? 0 : 15,
    questions: mystery ? [] : questions,
    elo:
      revealScores && me.ratingBefore != null && me.ratingDelta != null
        ? {
            before: me.ratingBefore,
            delta: me.ratingDelta,
            after: me.ratingBefore + me.ratingDelta,
          }
        : null,
    players: match.players.map((p) => {
      const tier = isBotTierId(p.botTier) ? p.botTier : null;
      const persona = "botPersona" in p ? p.botPersona : null;
      return {
        seat: p.seat,
        // Never expose bot identity to the client — bots read as regular rivals.
        isBot: false,
        botTier: null,
        botPersonaId: null,
        avatarKey: resolveAvatarKey(
          p.user?.avatarKey ?? persona?.avatarKey ?? null,
          p.userId ?? persona?.slug ?? persona?.displayName ?? `seat-${p.seat}`,
        ),
        avatarUrl: persona?.avatarUrl ?? null,
        finished: p.finished,
        isYou: p.userId === opts.userId,
        displayName:
          p.user?.displayName ??
          (p.isBot
            ? resolveBotLabel({ botTier: tier, personaName: persona?.displayName })
            : "حریف"),
        ratingClassic: p.user?.ratingClassic ?? null,
        ratingBefore: revealScores ? p.ratingBefore : null,
        ratingDelta: revealScores ? p.ratingDelta : null,
        score: revealScores || p.userId === opts.userId ? p.score : null,
      };
    }),
    myTurns: myTurns.map((t) => ({
      questionIndex: t.questionIndex,
      answeredAt: t.answeredAt,
      isCorrect: revealScores || Boolean(t.answeredAt) ? t.isCorrect : null,
      selectedKey: t.selectedKey,
    })),
  };
}

/**
 * Friendly open seats past friendlyBotAfterSeconds → invisible bot fill.
 * Optionally scope to one matchId (waiting poll).
 */
export async function processDueFriendlyBots(limit = 20, matchId?: string) {
  const config = await loadGameConfig();
  if (!canUseBot("FRIENDLY_DUEL", config.rankedBotEnabled)) {
    // canUseBot for friendly is always true; keep guard for future flags
  }
  const cutoff = new Date(Date.now() - config.friendlyBotAfterSeconds * 1000);
  const due = await prisma.match.findMany({
    where: {
      ...(matchId ? { id: matchId } : {}),
      kind: "FRIENDLY_DUEL",
      status: "WAITING",
      isBotMatch: false,
      isPrivate: false,
      updatedAt: { lte: cutoff },
    },
    include: { players: true },
    take: limit,
  });

  let n = 0;
  for (const m of due) {
    const host = m.players.find((p) => p.seat === 0);
    const tactical = isTacticalRule(m.ruleVersion);
    if (!host?.userId) continue;
    if (!tactical && !host.finished) continue;
    if (m.players.some((p) => p.seat === 1)) continue;
    if (tactical) {
      const tactic = await prisma.matchTactic.findUnique({
        where: { matchId: m.id },
        select: { actorSeat: true },
      });
      if (!tactic || tactic.actorSeat !== 1) continue;
    }
    try {
      await fillFriendlyBot({ matchId: m.id, hostUserId: host.userId });
      n += 1;
    } catch {
      /* concurrent accept/fill */
    }
  }
  n += await advanceDueTacticalBots(limit, matchId);
  return n;
}

async function listMyDuelsUncached(userId: string) {
  // Do not block lobby reads on expiry/bot fills — run in background.
  scheduleDuelMaintenance();

  const [rows, config, meUser] = await Promise.all([
    prisma.matchPlayer.findMany({
      where: {
        userId,
        match: {
          kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
          status: { in: [...ACTIVE_DUEL_STATUSES] },
        },
      },
      select: {
        seat: true,
        finished: true,
        match: {
          select: {
            id: true,
            kind: true,
            status: true,
            ruleVersion: true,
            deadlineAt: true,
            tactic: { select: { phase: true, actorSeat: true } },
            ticTacToeHand: { select: { status: true, nextSeat: true } },
            players: {
              orderBy: { seat: "asc" },
              select: {
                seat: true,
                userId: true,
                isBot: true,
                botTier: true,
                user: { select: { displayName: true, avatarKey: true } },
                botPersona: { select: { displayName: true, avatarKey: true } },
              },
            },
          },
        },
      },
      orderBy: { match: { updatedAt: "desc" } },
      take: 20,
    }),
    loadGameConfig(),
    prisma.user.findUnique({
      where: { id: userId },
      select: { level: true },
    }),
  ]);

  const level = meUser?.level ?? 1;
  const maxDuels = maxActiveDuelsForLevel(level, config);
  // Cap is ≤10; take 20 covers all active seats — skip a second count query.
  const activeDuels = rows.length;

  return {
    activeDuels,
    maxDuels,
    freeSlots: Math.max(0, maxDuels - activeDuels),
    items: rows.map((row) => {
      const opponent = row.match.players.find((p) => p.userId !== userId);
      const hoursLeft = row.match.deadlineAt
        ? Math.max(0, (row.match.deadlineAt.getTime() - Date.now()) / 3_600_000)
        : 24;
      const tactical = isTacticalRule(row.match.ruleVersion);
      const actorSeat = row.match.tactic?.actorSeat;
      const gridOpen = row.match.ticTacToeHand?.status === "OPEN";
      const yourTurn = gridOpen
        ? row.match.ticTacToeHand?.nextSeat === row.seat &&
          (row.match.status === "PLAYING" || row.match.status === "YOUR_TURN")
        : tactical
          ? row.match.tactic?.phase !== "DONE" &&
            actorSeat === row.seat &&
            (row.match.status === "PLAYING" || row.match.status === "YOUR_TURN")
          : !row.finished &&
            (row.match.status === "PLAYING" || row.match.status === "YOUR_TURN");
      // Finished seat still watches until match terminals (WAITING or opponent playing)
      const waiting = gridOpen
        ? row.match.ticTacToeHand?.nextSeat !== row.seat &&
          ACTIVE_DUEL_STATUSES.includes(row.match.status)
        : tactical
          ? row.match.tactic?.phase !== "DONE" &&
            actorSeat !== row.seat &&
            ACTIVE_DUEL_STATUSES.includes(row.match.status)
          : row.finished && ACTIVE_DUEL_STATUSES.includes(row.match.status);

      return {
        matchId: row.match.id,
        kind: row.match.kind,
        status: row.match.status,
        ruleVersion: row.match.ruleVersion,
        seat: row.seat,
        finished: row.finished,
        yourTurn,
        waiting,
        opponentName:
          opponent?.user?.displayName ??
          (opponent?.isBot
            ? resolveBotLabel({
                botTier: opponent.botTier,
                personaName: opponent.botPersona?.displayName,
              })
            : "در انتظار حریف"),
        opponentAvatarKey: resolveAvatarKey(
          opponent?.user?.avatarKey ?? opponent?.botPersona?.avatarKey ?? null,
          opponent?.userId ??
            opponent?.botPersona?.displayName ??
            opponent?.user?.displayName ??
            "opponent",
        ),
        deadlineAt: row.match.deadlineAt,
        hoursLeft: Math.round(hoursLeft * 10) / 10,
        timeLeftLabel: formatHoursLeft(hoursLeft),
      };
    }),
  };
}

export async function listMyDuels(userId: string): Promise<MyDuelsPayload> {
  return myDuelsCache.getOrLoad(userId, () =>
    listMyDuelsUncached(userId),
  ) as Promise<MyDuelsPayload>;
}

function formatHoursLeft(hours: number) {
  if (hours <= 0) return "منقضی";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}د`;
  if (hours < 24) return `${Math.floor(hours)}س`;
  const d = Math.floor(hours / 24);
  const h = Math.floor(hours % 24);
  return h > 0 ? `${d}ر ${h}س` : `${d}ر`;
}

/**
 * Simple matchmaking: accept oldest open WAITING duel of the requested kind
 * that the caller is not already in.
 */
export async function joinOpenDuel(opts: {
  guestUserId: string;
  guestLevel: number;
  kind: MatchKind;
  /** classic = default 10Q. higher / tactical / category-rival / mystery = specialty queues. */
  rule?: "classic" | "higher" | "tactical" | "category-rival" | "mystery";
}) {
  if (!isDuelKind(opts.kind)) {
    throw Object.assign(new Error("نوع مچ دوئل نیست"), { status: 400 });
  }

  await expireOverdueDuels(20);

  const tactical = opts.rule === "tactical";
  const rival = opts.rule === "category-rival";
  const higher = opts.rule === "higher";
  const mystery = opts.rule === "mystery";
  if (higher) {
    const cfg = await loadGameConfig();
    if (!cfg.higherLowerEnabled) {
      throw Object.assign(new Error("مود بیشتر یا کمتر الان خاموش است"), { status: 403 });
    }
  }
  if (mystery) {
    const cfg = await loadGameConfig();
    if (!cfg.mysteryPlayerDuelEnabled) {
      throw Object.assign(new Error("دوئل «من کی‌ام؟» الان خاموش است"), { status: 403 });
    }
  }
  const candidates = await prisma.match.findMany({
    where: {
      kind: opts.kind,
      status: "WAITING",
      isPrivate: false,
      ...(tactical
        ? { ruleVersion: TACTICAL_RULE }
        : rival
          ? { ruleVersion: CATEGORY_RIVAL_RULE }
          : higher
            ? { ruleVersion: { startsWith: "higher" } }
            : mystery
              ? { ruleVersion: { startsWith: "mystery" } }
              : {
                  NOT: {
                    OR: [
                      { ruleVersion: { startsWith: "tactical" } },
                      { ruleVersion: { startsWith: "category-rival" } },
                      { ruleVersion: { startsWith: "higher" } },
                      { ruleVersion: { startsWith: "mystery" } },
                    ],
                  },
                }),
      deadlineAt: { gt: new Date() },
      // Classic / higher / rival / mystery: host finished seat. Tactical: host waiting after round handoff.
      ...(tactical
        ? { players: { none: { seat: 1 } } }
        : { players: { some: { seat: 0, finished: true } } }),
    },
    include: {
      players: true,
      ...(tactical
        ? { tactic: { select: { actorSeat: true as const, phase: true as const } } }
        : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 30,
  });

  const open = candidates.find((m) => {
    if (m.players.some((p) => p.userId === opts.guestUserId)) return false;
    if (m.players.some((p) => p.seat === 1)) return false;
    if (!tactical) return m.players.length === 1;
    const host = m.players.find((p) => p.seat === 0);
    const tactic = (m as { tactic?: { actorSeat: number; phase: string } | null }).tactic;
    return Boolean(host && tactic && tactic.actorSeat === 1 && tactic.phase === "PLAY");
  });

  if (!open) {
    throw Object.assign(new Error("حریف در انتظار پیدا نشد — خودت شروع کن"), {
      status: 404,
    });
  }

  return acceptDuelInvite({
    matchId: open.id,
    guestUserId: opts.guestUserId,
    guestLevel: opts.guestLevel,
  });
}

/** Join WAITING duel by short invite code (or full matchId for back-compat). */
export async function joinDuelByInviteCode(opts: {
  code: string;
  guestUserId: string;
  guestLevel: number;
}) {
  const code = normalizeInviteCode(opts.code);
  if (code.length < 4) {
    throw Object.assign(new Error("کد دعوت نامعتبر"), { status: 400 });
  }

  await expireOverdueDuels(20);

  const match =
    (await prisma.match.findFirst({
      where: {
        inviteCode: code,
        kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
      },
      select: { id: true, status: true },
    })) ??
    (await prisma.match.findFirst({
      where: {
        id: opts.code.trim(),
        kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
      },
      select: { id: true, status: true },
    }));

  if (!match) {
    throw Object.assign(new Error("دعوت پیدا نشد"), { status: 404 });
  }

  return acceptDuelInvite({
    matchId: match.id,
    guestUserId: opts.guestUserId,
    guestLevel: opts.guestLevel,
  });
}

/**
 * Friendly-only: fill seat 1 with a bot that auto-answers, then COMPLETE.
 * GDD: ranked never uses bots.
 */
export async function fillFriendlyBot(opts: { matchId: string; hostUserId: string }) {
  const config = await loadGameConfig();
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: true,
      turns: { where: { seat: 0 }, orderBy: { questionIndex: "asc" } },
    },
  });

  if (!match || !isDuelKind(match.kind)) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }
  if (isTacticalRule(match.ruleVersion)) {
    return runTacticalBotFill({ matchId: opts.matchId, hostUserId: opts.hostUserId });
  }
  if (isMysteryRule(match.ruleVersion)) {
    return fillMysteryBot(opts);
  }
  if (!canUseBot(match.kind, config.rankedBotEnabled)) {
    throw Object.assign(new Error("این مود جستجوی سریع ندارد"), { status: 400 });
  }
  if (match.status !== "WAITING") {
    throw Object.assign(new Error("فقط در انتظار حریف می‌توان جستجوی سریع زد"), { status: 400 });
  }
  if (match.deadlineAt && match.deadlineAt.getTime() < Date.now()) {
    await expireMatch(match.id, match.status);
    throw Object.assign(new Error("مهلت دعوت تمام شده"), { status: 410 });
  }

  const host = match.players.find((p) => p.seat === 0);
  if (!host || host.userId !== opts.hostUserId) {
    throw Object.assign(new Error("فقط میزبان می‌تواند جستجوی سریع بزند"), { status: 403 });
  }
  if (!host.finished) {
    throw Object.assign(new Error("اول باید تلاشت تمام شود"), { status: 400 });
  }
  if (match.players.some((p) => p.seat === 1)) {
    throw Object.assign(new Error("حریف از قبل نشسته"), { status: 409 });
  }

  const hostUser = await prisma.user.findUnique({
    where: { id: opts.hostUserId },
    select: { level: true, ratingClassic: true },
  });
  const knobs = pickBotTierKnobs(config);
  const botTier: BotTierId = selectBotTier(
    {
      level: hostUser?.level ?? 1,
      ratingClassic: hostUser?.ratingClassic ?? 1000,
    },
    knobs,
  );
  const persona = await pickActiveBotPersona(botTier);

  const questionIds = match.turns.map((t) => t.questionId);
  const questions = await prisma.question.findMany({
    where: { id: { in: questionIds } },
    select: { id: true, correctKey: true },
  });
  const correctById = new Map(questions.map((q) => [q.id, q.correctKey]));
  const higherSudden = isHigherSuddenRule(match.ruleVersion);

  const sim = simulateBotAnswers({
    questionIds,
    correctById,
    tier: botTier,
    knobs,
    accuracyPctOverride: persona?.accuracyPct ?? null,
  });

  // Higher duel: bot plays until first miss; score = streak length.
  let botAnswers = sim.answers.map((a) => ({
    matchId: match.id,
    seat: 1,
    questionIndex: a.questionIndex,
    questionId: a.questionId,
    selectedKey: a.selectedKey,
    isCorrect: a.isCorrect,
    answeredAt: new Date(),
    timeMs: a.timeMs,
  }));
  let botScore = sim.score;
  let botCorrect = sim.correctCount;
  if (higherSudden) {
    const trimmed: typeof botAnswers = [];
    let streak = 0;
    for (const a of botAnswers) {
      trimmed.push(a);
      if (a.isCorrect) streak += 1;
      else break;
    }
    botAnswers = trimmed;
    botCorrect = streak;
    botScore = streak;
  }
  const label = resolveBotLabel({
    botTier,
    personaName: persona?.displayName,
  });

  const hostCorrect = await prisma.matchTurn.count({
    where: { matchId: match.id, seat: 0, isCorrect: true },
  });
  const balance = await loadBalanceConfig();
  let hostRewards: RewardBundle = { xp: 0, coin: 0, money: 0, fan: 0 };

  await prisma.$transaction(async (tx) => {
    await tx.matchPlayer.create({
      data: {
        matchId: match.id,
        userId: null,
        seat: 1,
        isBot: true,
        botTier,
        botPersonaId: persona?.id ?? null,
        score: botScore,
        finished: true,
      },
    });
    await tx.matchTurn.createMany({ data: botAnswers });
    if (!higherSudden) {
      await skipPendingGridHand(tx, match.id);
    }
    const done = await tx.match.updateMany({
      where: { id: match.id, status: "WAITING" },
      data: { status: "COMPLETED", isBotMatch: true },
    });
    if (done.count === 0) {
      throw Object.assign(new Error("وضعیت دوئل عوض شد"), { status: 409 });
    }
    if (host.userId) {
      const flags = await resolveDuelEconomyFlags({
        userId: host.userId,
        kind: match.kind === "RANKED_DUEL" ? "RANKED_DUEL" : "FRIENDLY_DUEL",
        isPrivate: match.isPrivate,
        cfg: balance,
        db: tx,
      });
      hostRewards = duelSeatRewards(hostCorrect, balance, flags);
      await tx.user.update({
        where: { id: host.userId },
        data: {
          xp: { increment: hostRewards.xp },
          coin: { increment: hostRewards.coin },
          money: { increment: hostRewards.money },
        },
      });
      await storeSeatRewards(tx, host.id, hostRewards);
      if (higherSudden && hostCorrect > 0) {
        await tx.user.updateMany({
          where: { id: host.userId, higherBestStreak: { lt: hostCorrect } },
          data: { higherBestStreak: hostCorrect },
        });
      }
    }
  });

  {
    const { recordProductEvent } = await import("@/lib/product-events");
    await recordProductEvent({
      name: "duel_complete",
      userId: host.userId,
      matchId: match.id,
      props: { source: "bot_fill", kind: match.kind, ruleVersion: match.ruleVersion },
    });
  }

  if (host.userId) {
    const { recordClassicDuelCategoryStats } = await import("@/lib/category-stats");
    await recordClassicDuelCategoryStats(match.id, match.ruleVersion);
    const rival = isCategoryRivalRule(match.ruleVersion);
    const categoryEvents = rival
      ? await categoryRivalMissionEvents(match.id, 0)
      : {};
    await bumpMissions(host.userId, {
      classicMatch: 0,
      duelMatch: 1,
      correctAnswers: hostCorrect,
      ...categoryEvents,
    });
    await syncUserLevel(host.userId);
    const { markFirstOfficialMatch } = await import("@/lib/onboarding");
    await markFirstOfficialMatch({
      userId: host.userId,
      matchKind: "FRIENDLY_DUEL",
    });
  }

  return {
    matchId: match.id,
    status: "COMPLETED" as MatchStatus,
    isBotMatch: true,
    botTier,
    botPersonaId: persona?.id ?? null,
    botSlug: persona?.slug ?? null,
    botDisplayName: label,
    botAvatarKey: persona?.avatarKey ?? null,
    botAccuracyPct: sim.accuracyPct,
    hostScore: host.score,
    botScore,
    hostCorrect,
    botCorrect,
    rewards: hostRewards,
  };
}
