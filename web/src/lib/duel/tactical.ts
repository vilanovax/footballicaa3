import { MatchKind, MatchStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  duelSeatRewards,
  loadBalanceConfig,
  pairEloK,
  rankedFanForOutcome,
  type RewardBundle,
} from "@/lib/balance";
import { resolveDuelEconomyFlags } from "@/lib/reward-policy";
import { storeSeatRewards } from "@/lib/match-rewards";
import { applyEloPair } from "@/lib/elo";
import {
  isBotTierId,
  pickBotTierKnobs,
  selectBotTier,
  simulateBotAnswers,
  type BotTierId,
} from "@/lib/bot-tiers";
import { resolveAvatarKey } from "@/lib/avatars";
import { pickActiveBotPersona, resolveBotLabel } from "@/lib/bot-persona";
import {
  findPlayableQuestions,
  parseLocale,
  parseMarket,
  pickRandom,
  poolTakeFor,
  primaryCategoryTitle,
  type ContentMarket,
  type PlayableQuestion,
} from "@/lib/content";
import { getGameConfig } from "@/lib/game-config";
import { bumpMissions, syncUserLevel } from "@/lib/missions";
import { invalidateMyDuelsCache } from "./cache";
import { isDuelKind, maxActiveDuelsForLevel, nextStatus } from "./transitions";

export const TACTICAL_RULE = "tactical-v1";
export const TACTICAL_ROUNDS = 6;
export const TACTICAL_Q_PER_ROUND = 5;
export const TACTICAL_OFFERS = 3;
export const TACTICAL_MIN_CATEGORIES = 6;
/** Remote Postgres (feedban) regularly exceeds Prisma's 5s interactive default. */
const TX_OPTS = { maxWait: 25_000, timeout: 45_000 } as const;
const KEYS = new Set(["A", "B", "C", "D"]);
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function isTacticalRule(rule: string | null | undefined) {
  return (rule ?? "").startsWith("tactical");
}

export function pickerSeatForRound(roundIndex: number) {
  return roundIndex % 2;
}

function fail(message: string, status: number): never {
  throw Object.assign(new Error(message), { status });
}

function randomInviteCode(len = 6) {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)]!;
  }
  return out;
}

async function allocateInviteCode() {
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = randomInviteCode(6);
    const hit = await prisma.match.findUnique({
      where: { inviteCode: code },
      select: { id: true },
    });
    if (!hit) return code;
  }
  fail("ساخت کد دعوت ناموفق", 500);
}

type Tx = Prisma.TransactionClient;

export type TacticalOffer = {
  id: string;
  slug: string;
  titleFa: string;
  correctCount: number;
  attemptCount: number;
  roundsWon: number;
};

export type TacticalQuestion = {
  index: number;
  id: string;
  prompt: string;
  category: string;
  options: { key: string; text: string }[];
};

type RoundCall = "win0" | "win1" | "draw" | null;

function roundSpan(roundIndex: number) {
  const from = roundIndex * TACTICAL_Q_PER_ROUND;
  return { from, to: from + TACTICAL_Q_PER_ROUND };
}

function toQuestions(rows: PlayableQuestion[], startIndex: number): TacticalQuestion[] {
  return rows.map((q, offset) => ({
    index: startIndex + offset,
    id: q.id,
    prompt: q.promptFa,
    category: primaryCategoryTitle(q),
    options: [
      { key: "A", text: q.optionA },
      { key: "B", text: q.optionB },
      { key: "C", text: q.optionC },
      { key: "D", text: q.optionD },
    ],
  }));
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
          category: { select: { slug: true, titleFa: true, scope: true, sortOrder: true } },
        },
        orderBy: { category: { sortOrder: "asc" } },
      },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) fail("بانک سؤال ناقص", 500);
    return row;
  });
}

const matchInclude = {
  tactic: true,
  players: true,
  rounds: { orderBy: { index: "asc" as const } },
  roundOffers: true,
} satisfies Prisma.MatchInclude;

type TacticMatch = Prisma.MatchGetPayload<{ include: typeof matchInclude }>;

async function loadMatch(matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: matchInclude,
  });
  if (!match || !isDuelKind(match.kind) || !isTacticalRule(match.ruleVersion) || !match.tactic) {
    fail("دوئل تاکتیک پیدا نشد", 404);
  }
  return match;
}

async function eligibleCategoryIds(opts: {
  market: ContentMarket;
  locale: string;
  exclude: string[];
}) {
  const grouped = await prisma.questionCategory.groupBy({
    by: ["categoryId"],
    where: {
      category: {
        isActive: true,
        allowedLocales: { has: opts.locale },
        ...(opts.market === "GLOBAL" ? { scope: "GLOBAL" } : {}),
        ...(opts.exclude.length ? { id: { notIn: opts.exclude } } : {}),
      },
      question: {
        isPublished: true,
        locale: opts.locale,
        template: "CLASSIC_MCQ",
      },
    },
    _count: { questionId: true },
  });
  return grouped
    .filter((row) => row._count.questionId >= TACTICAL_Q_PER_ROUND)
    .map((row) => row.categoryId);
}

async function ensureOffers(
  db: Tx | typeof prisma,
  matchId: string,
  roundIndex: number,
  usedCategoryIds: string[],
) {
  const existing = await db.matchRoundOffer.findMany({
    where: { matchId, roundIndex },
    select: { categoryId: true },
  });
  if (existing.length >= TACTICAL_OFFERS) return;

  const ids = await eligibleCategoryIds({
    market: "IR",
    locale: "fa",
    exclude: usedCategoryIds,
  });
  const fresh = ids.filter((id) => !existing.some((row) => row.categoryId === id));
  if (fresh.length < TACTICAL_OFFERS) {
    fail("دستهٔ آزاد برای این راند کافی نیست", 400);
  }
  const picked = pickRandom(fresh, TACTICAL_OFFERS);
  await db.matchRoundOffer.createMany({
    data: picked.map((categoryId) => ({ matchId, roundIndex, categoryId })),
    skipDuplicates: true,
  });
}

async function offersFor(matchId: string, roundIndex: number, userId: string | null): Promise<TacticalOffer[]> {
  const rows = await prisma.matchRoundOffer.findMany({
    where: { matchId, roundIndex },
    include: { category: { select: { id: true, slug: true, titleFa: true } } },
    orderBy: { category: { sortOrder: "asc" } },
  });
  const stats = userId
    ? await prisma.playerCategoryStat.findMany({
        where: { userId, categoryId: { in: rows.map((r) => r.categoryId) } },
      })
    : [];
  const byCat = new Map(stats.map((s) => [s.categoryId, s]));
  return rows.map((row) => {
    const stat = byCat.get(row.categoryId);
    return {
      id: row.category.id,
      slug: row.category.slug,
      titleFa: row.category.titleFa,
      correctCount: stat?.correctCount ?? 0,
      attemptCount: stat?.attemptCount ?? 0,
      roundsWon: stat?.roundsWon ?? 0,
    };
  });
}

function usedCategoryIds(match: TacticMatch) {
  return match.rounds.map((r) => r.categoryId);
}

function usedQuestionIds(match: TacticMatch) {
  return new Set(match.rounds.flatMap((r) => r.questionIds));
}

async function sampleRoundQuestions(categoryId: string, blocked: Set<string>) {
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { slug: true, titleFa: true },
  });
  if (!category) fail("دسته پیدا نشد", 404);
  const pool = await findPlayableQuestions({
    market: "IR",
    locale: "fa",
    categorySlugs: [category.slug],
    template: "CLASSIC_MCQ",
    take: poolTakeFor(40),
  });
  const fresh = pool.filter((q) => !blocked.has(q.id));
  if (fresh.length < TACTICAL_Q_PER_ROUND) {
    fail(`سؤال کافی در «${category.titleFa}» نیست`, 400);
  }
  return {
    titleFa: category.titleFa,
    questions: pickRandom(fresh, TACTICAL_Q_PER_ROUND),
  };
}

function roundCallFor(seat: number, result: RoundCall) {
  if (!result) return null;
  if (result === "draw") return "مساوی راند · بدون گل";
  const winner = result === "win0" ? 0 : 1;
  return winner === seat ? "گل برای تو" : "گل برای حریف";
}

async function bumpCategoryAttempt(
  tx: Tx,
  userId: string,
  categoryId: string,
  isCorrect: boolean,
) {
  await tx.playerCategoryStat.upsert({
    where: { userId_categoryId: { userId, categoryId } },
    create: {
      userId,
      categoryId,
      attemptCount: 1,
      correctCount: isCorrect ? 1 : 0,
    },
    update: {
      attemptCount: { increment: 1 },
      correctCount: { increment: isCorrect ? 1 : 0 },
    },
  });
}

async function scoreRoundIfReady(
  db: Tx | typeof prisma,
  matchId: string,
  roundIndex: number,
): Promise<RoundCall> {
  const round = await db.matchRound.findUnique({
    where: { matchId_index: { matchId, index: roundIndex } },
  });
  if (!round) fail("راند پیدا نشد", 500);
  if (round.status === "SCORED") {
    if (round.goalSeat === 0) return "win0";
    if (round.goalSeat === 1) return "win1";
    return "draw";
  }

  const { from, to } = roundSpan(roundIndex);
  const turns = await db.matchTurn.findMany({
    where: { matchId, questionIndex: { gte: from, lt: to } },
  });
  const seatTurns = (seat: number) => turns.filter((t) => t.seat === seat && t.answeredAt);
  const s0 = seatTurns(0);
  const s1 = seatTurns(1);
  if (s0.length < TACTICAL_Q_PER_ROUND || s1.length < TACTICAL_Q_PER_ROUND) return null;

  const c0 = s0.filter((t) => t.isCorrect).length;
  const c1 = s1.filter((t) => t.isCorrect).length;
  const goalSeat = c0 > c1 ? 0 : c1 > c0 ? 1 : null;
  await db.matchRound.update({
    where: { id: round.id },
    data: { status: "SCORED", correct0: c0, correct1: c1, goalSeat },
  });

  const goals0 = await db.matchRound.count({ where: { matchId, goalSeat: 0 } });
  const goals1 = await db.matchRound.count({ where: { matchId, goalSeat: 1 } });
  await db.matchPlayer.updateMany({ where: { matchId, seat: 0 }, data: { score: goals0 } });
  await db.matchPlayer.updateMany({ where: { matchId, seat: 1 }, data: { score: goals1 } });

  const players = await db.matchPlayer.findMany({ where: { matchId } });
  for (const player of players) {
    if (!player.userId || player.isBot) continue;
    const won = goalSeat === player.seat;
    await db.playerCategoryStat.upsert({
      where: { userId_categoryId: { userId: player.userId, categoryId: round.categoryId } },
      create: {
        userId: player.userId,
        categoryId: round.categoryId,
        roundsPlayed: 1,
        roundsWon: won ? 1 : 0,
      },
      update: {
        roundsPlayed: { increment: 1 },
        roundsWon: { increment: won ? 1 : 0 },
      },
    });
  }

  if (goalSeat === 0) return "win0";
  if (goalSeat === 1) return "win1";
  return "draw";
}

type TacticalElo = {
  before: number;
  delta: number;
  after: number;
  opponentBefore: number;
  opponentDelta: number;
};

async function countCompletedRanked(db: Tx | typeof prisma, userId: string) {
  return db.matchPlayer.count({
    where: {
      userId,
      isBot: false,
      finished: true,
      match: { kind: "RANKED_DUEL", status: "COMPLETED" },
    },
  });
}

async function finishTacticalMatch(
  db: Tx | typeof prisma,
  matchId: string,
  balanceIn?: Awaited<ReturnType<typeof loadBalanceConfig>>,
  actorUserId?: string,
) {
  const matchMeta = await db.match.findUnique({
    where: { id: matchId },
    select: { kind: true, isBotMatch: true, isPrivate: true },
  });
  if (!matchMeta) return { completed: false as const, rewards: null, elo: null };

  const completed = await db.match.updateMany({
    where: { id: matchId, status: { in: ["PLAYING", "YOUR_TURN", "WAITING"] } },
    data: { status: "COMPLETED" },
  });
  if (completed.count !== 1) return { completed: false as const, rewards: null, elo: null };

  await db.matchTactic.update({
    where: { matchId },
    data: { phase: "DONE" },
  });
  await db.matchPlayer.updateMany({
    where: { matchId },
    data: { finished: true },
  });

  const balance = balanceIn ?? (await loadBalanceConfig());
  const ranked = matchMeta.kind === "RANKED_DUEL";
  const players = await db.matchPlayer.findMany({ where: { matchId } });
  let rewards: RewardBundle | null = null;
  for (const player of players) {
    const correctCount = await db.matchTurn.count({
      where: { matchId, seat: player.seat, isCorrect: true },
    });
    if (player.userId && !player.isBot) {
      const flags = await resolveDuelEconomyFlags({
        userId: player.userId,
        kind: matchMeta.kind,
        isPrivate: matchMeta.isPrivate,
        cfg: balance,
        db,
      });
      const seatRewards = duelSeatRewards(correctCount, balance, flags);
      await db.user.update({
        where: { id: player.userId },
        data: {
          xp: { increment: seatRewards.xp },
          coin: { increment: seatRewards.coin },
          money: { increment: seatRewards.money },
        },
      });
      await storeSeatRewards(db, player.id, seatRewards);
      if (!actorUserId || player.userId === actorUserId) rewards = seatRewards;
    }
  }

  // Elo only for human vs human ranked — bot fallback does not move rating.
  let elo: TacticalElo | null = null;
  if (ranked) {
    const humans = players.filter((p) => p.userId && !p.isBot);
    if (humans.length === 2) {
      const a = humans[0]!;
      const b = humans[1]!;
      const users = await db.user.findMany({
        where: { id: { in: [a.userId!, b.userId!] } },
        select: { id: true, ratingClassic: true },
      });
      const ratingA = users.find((u) => u.id === a.userId)?.ratingClassic ?? 1000;
      const ratingB = users.find((u) => u.id === b.userId)?.ratingClassic ?? 1000;
      const gamesA = await countCompletedRanked(db, a.userId!);
      const gamesB = await countCompletedRanked(db, b.userId!);
      const k = pairEloK(Math.max(0, gamesA - 1), Math.max(0, gamesB - 1), balance);
      const pair = applyEloPair({
        ratingA,
        ratingB,
        scoreA: a.score,
        scoreB: b.score,
        k,
      });
      await db.user.update({
        where: { id: a.userId! },
        data: {
          ratingClassic: pair.afterA,
          fan: { increment: rankedFanForOutcome(pair.outcomeA, balance) },
        },
      });
      await db.user.update({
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
      await db.matchPlayer.update({
        where: { id: a.id },
        data: { ratingBefore: ratingA, ratingDelta: pair.deltaA, rewardFan: fanA },
      });
      await db.matchPlayer.update({
        where: { id: b.id },
        data: { ratingBefore: ratingB, ratingDelta: pair.deltaB, rewardFan: fanB },
      });
      if (actorUserId === a.userId && rewards) rewards = { ...rewards, fan: fanA };
      if (actorUserId === b.userId && rewards) rewards = { ...rewards, fan: fanB };
      if (actorUserId === a.userId) {
        elo = {
          before: ratingA,
          delta: pair.deltaA,
          after: pair.afterA,
          opponentBefore: ratingB,
          opponentDelta: pair.deltaB,
        };
      } else if (actorUserId === b.userId) {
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

  await db.productEvent.create({
    data: {
      name: "duel_complete",
      userId: actorUserId ?? null,
      matchId,
      props: { source: "tactical", kind: matchMeta.kind },
    },
  });

  return { completed: true as const, rewards, elo };
}

async function handoffDeadline() {
  const config = await getGameConfig();
  return new Date(Date.now() + config.secondPlayerDeadlineHours * 60 * 60 * 1000);
}

type AdvanceOpts = {
  deadlineAt?: Date;
  balance?: Awaited<ReturnType<typeof loadBalanceConfig>>;
};

/**
 * Seat just finished `roundIndex`. Score if both sides are in, then either
 * give this seat the next pick or pass the mirror to the other seat.
 * Prefer calling with `prisma` (not an interactive tx) — remote DBs time out
 * when getGameConfig / eligibleCategoryIds nest inside $transaction.
 */
async function advanceAfterRound(
  db: Tx | typeof prisma,
  match: TacticMatch,
  seat: number,
  roundIndex: number,
  opts: AdvanceOpts = {},
): Promise<{ step: "pick" | "wait" | "done"; result: RoundCall }> {
  const result = await scoreRoundIfReady(db, match.id, roundIndex);
  const iAmPicker = pickerSeatForRound(roundIndex) === seat;
  const nextRound = roundIndex + 1;

  if (!iAmPicker) {
    if (nextRound >= TACTICAL_ROUNDS) {
      const actorUserId = match.players.find((p) => p.seat === seat)?.userId ?? undefined;
      await finishTacticalMatch(db, match.id, opts.balance, actorUserId ?? undefined);
      return { step: "done", result };
    }
    const used = usedCategoryIds(match);
    await db.matchTactic.update({
      where: { matchId: match.id },
      data: { phase: "PICK", actorSeat: seat, roundIndex: nextRound },
    });
    await db.match.update({
      where: { id: match.id },
      data: { status: "PLAYING" },
    });
    await ensureOffers(db, match.id, nextRound, used);
    return { step: "pick", result };
  }

  const opponent = 1 - seat;
  const oppPlayer = match.players.find((p) => p.seat === opponent);
  await db.matchTactic.update({
    where: { matchId: match.id },
    data: { phase: "PLAY", actorSeat: opponent, roundIndex },
  });
  const deadlineAt = opts.deadlineAt ?? (await handoffDeadline());
  await db.match.update({
    where: { id: match.id },
    data: {
      status: oppPlayer ? "YOUR_TURN" : "WAITING",
      deadlineAt,
    },
  });
  return { step: "wait", result };
}

async function questionsForSeatRound(matchId: string, seat: number, roundIndex: number) {
  const { from, to } = roundSpan(roundIndex);
  const turns = await prisma.matchTurn.findMany({
    where: { matchId, seat, questionIndex: { gte: from, lt: to } },
    orderBy: { questionIndex: "asc" },
  });
  if (turns.length < TACTICAL_Q_PER_ROUND) return [];
  const playable = await loadQuestionsByIds(turns.map((t) => t.questionId));
  return toQuestions(playable, from);
}

export async function createTacticalDuel(opts: {
  hostUserId: string;
  hostLevel: number;
  market?: ContentMarket;
  locale?: string;
  isPrivate?: boolean;
  /** Ranked tactical: open queue, bot fallback, Elo vs humans only. */
  kind?: MatchKind;
}) {
  invalidateMyDuelsCache(opts.hostUserId);
  const config = await getGameConfig();
  const cap = maxActiveDuelsForLevel(opts.hostLevel, config);
  const active = await prisma.matchPlayer.count({
    where: {
      userId: opts.hostUserId,
      match: {
        kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
        status: { in: ["CREATED", "WAITING", "PLAYING", "YOUR_TURN"] },
      },
    },
  });
  if (active >= cap) fail(`سقف دوئل فعال (${cap}) پر است`, 400);

  const kind: MatchKind =
    opts.kind === "RANKED_DUEL" ? "RANKED_DUEL" : "FRIENDLY_DUEL";
  const privateMatch = kind === "RANKED_DUEL" ? false : opts.isPrivate === true;

  const market = parseMarket(opts.market);
  const locale = parseLocale(opts.locale ?? "fa");
  const pool = await eligibleCategoryIds({ market, locale, exclude: [] });
  if (pool.length < TACTICAL_MIN_CATEGORIES) {
    fail(`برای تاکتیک حداقل ${TACTICAL_MIN_CATEGORIES} دسته با سؤال کافی لازم است`, 400);
  }

  const inviteCode = await allocateInviteCode();
  const deadlineAt = new Date(Date.now() + config.secondPlayerDeadlineHours * 60 * 60 * 1000);

  const match = await prisma.match.create({
    data: {
      kind,
      status: "PLAYING",
      ruleVersion: TACTICAL_RULE,
      questionCount: TACTICAL_ROUNDS * TACTICAL_Q_PER_ROUND,
      deadlineAt,
      isBotMatch: false,
      isPrivate: privateMatch,
      inviteCode,
      players: { create: { userId: opts.hostUserId, seat: 0, isBot: false } },
      tactic: { create: { phase: "PICK", actorSeat: 0, roundIndex: 0 } },
    },
  });

  await ensureOffers(prisma, match.id, 0, []);
  const offers = await offersFor(match.id, 0, opts.hostUserId);

  return {
    matchId: match.id,
    kind: match.kind,
    status: match.status,
    ruleVersion: TACTICAL_RULE,
    deadlineAt,
    deadlineHours: config.secondPlayerDeadlineHours,
    market,
    locale,
    seat: 0,
    inviteCode,
    isPrivate: privateMatch,
    ranked: kind === "RANKED_DUEL",
    step: "pick" as const,
    offers,
    questions: [] as TacticalQuestion[],
    secondsPerQuestion: 15,
    questionCount: TACTICAL_Q_PER_ROUND,
    roundLabel: "راند ۱ · انتخاب تو",
  };
}

export async function pickTacticalCategory(opts: {
  matchId: string;
  userId: string;
  categoryId: string;
}) {
  invalidateMyDuelsCache(opts.userId);
  const match = await loadMatch(opts.matchId);
  if (match.status !== "PLAYING" && match.status !== "YOUR_TURN") {
    fail("الان نوبت انتخاب دسته نیست", 400);
  }
  const me = match.players.find((p) => p.userId === opts.userId && !p.isBot);
  if (!me) fail("دسترسی نداری", 403);
  if (!match.tactic || match.tactic.phase !== "PICK" || match.tactic.actorSeat !== me.seat) {
    fail("نوبت انتخاب دستهٔ تو نیست", 400);
  }
  if (pickerSeatForRound(match.tactic.roundIndex) !== me.seat) {
    fail("این راند را حریف انتخاب می‌کند", 400);
  }

  const offer = match.roundOffers.find(
    (row) => row.roundIndex === match.tactic!.roundIndex && row.categoryId === opts.categoryId,
  );
  if (!offer) {
    await ensureOffers(prisma, match.id, match.tactic.roundIndex, usedCategoryIds(match));
    const refreshed = await prisma.matchRoundOffer.findFirst({
      where: {
        matchId: match.id,
        roundIndex: match.tactic.roundIndex,
        categoryId: opts.categoryId,
      },
    });
    if (!refreshed) fail("این دسته بین گزینه‌های این راند نیست", 400);
  }
  if (usedCategoryIds(match).includes(opts.categoryId)) {
    fail("این دسته قبلاً در بازی انتخاب شده", 400);
  }

  const sampled = await sampleRoundQuestions(opts.categoryId, usedQuestionIds(match));
  const roundIndex = match.tactic.roundIndex;
  const { from } = roundSpan(roundIndex);

  await prisma.$transaction(async (tx) => {
    const locked = await tx.matchTactic.updateMany({
      where: {
        matchId: match.id,
        phase: "PICK",
        actorSeat: me.seat,
        roundIndex,
      },
      data: { phase: "PLAY" },
    });
    if (locked.count !== 1) fail("نوبت انتخاب عوض شد", 409);

    await tx.matchRound.create({
      data: {
        matchId: match.id,
        index: roundIndex,
        pickerSeat: me.seat,
        categoryId: opts.categoryId,
        status: "OPEN",
        questionIds: sampled.questions.map((q) => q.id),
      },
    });
    await tx.matchTurn.createMany({
      data: sampled.questions.map((q, offset) => ({
        matchId: match.id,
        seat: me.seat,
        questionIndex: from + offset,
        questionId: q.id,
      })),
    });
    await tx.match.update({
      where: { id: match.id },
      data: { status: "PLAYING" },
    });
  }, TX_OPTS);

  return {
    matchId: match.id,
    step: "play" as const,
    seat: me.seat,
    roundIndex,
    roundLabel: `راند ${roundIndex + 1} · ${sampled.titleFa}`,
    categoryTitle: sampled.titleFa,
    questions: toQuestions(sampled.questions, from),
    secondsPerQuestion: 15,
    questionCount: TACTICAL_Q_PER_ROUND,
  };
}

async function mirrorTurns(tx: Tx, matchId: string, seat: number, roundIndex: number, questionIds: string[]) {
  const { from } = roundSpan(roundIndex);
  const existing = await tx.matchTurn.count({
    where: {
      matchId,
      seat,
      questionIndex: { gte: from, lt: from + TACTICAL_Q_PER_ROUND },
    },
  });
  if (existing >= TACTICAL_Q_PER_ROUND) return;
  await tx.matchTurn.createMany({
    data: questionIds.map((questionId, offset) => ({
      matchId,
      seat,
      questionIndex: from + offset,
      questionId,
    })),
    skipDuplicates: true,
  });
}

export async function acceptTacticalInvite(opts: {
  matchId: string;
  guestUserId: string;
  guestLevel: number;
}) {
  invalidateMyDuelsCache(opts.guestUserId);
  const config = await getGameConfig();
  const cap = maxActiveDuelsForLevel(opts.guestLevel, config);
  const active = await prisma.matchPlayer.count({
    where: {
      userId: opts.guestUserId,
      match: {
        kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
        status: { in: ["CREATED", "WAITING", "PLAYING", "YOUR_TURN"] },
      },
    },
  });
  if (active >= cap) fail(`سقف دوئل فعال (${cap}) پر است`, 400);

  const match = await loadMatch(opts.matchId);
  if (match.status !== "WAITING") fail("این دعوت قابل پذیرش نیست", 400);
  if (match.deadlineAt && match.deadlineAt.getTime() < Date.now()) {
    await prisma.match.updateMany({
      where: { id: match.id, status: "WAITING" },
      data: { status: "EXPIRED" },
    });
    fail("مهلت دعوت تمام شده", 410);
  }
  if (match.players.some((p) => p.userId === opts.guestUserId)) {
    fail("خودت عضو این دوئل هستی", 400);
  }
  if (match.players.some((p) => p.seat === 1)) fail("جای خالی نیست", 409);
  if (!match.tactic || match.tactic.actorSeat !== 1 || match.tactic.phase !== "PLAY") {
    fail("میزبان هنوز راند اول را تمام نکرده", 400);
  }

  const round = match.rounds.find((r) => r.index === match.tactic!.roundIndex);
  if (!round || round.questionIds.length < TACTICAL_Q_PER_ROUND) {
    fail("دک راند میزبان ناقص است", 500);
  }

  await prisma.$transaction(async (tx) => {
    await tx.matchPlayer.create({
      data: { matchId: match.id, userId: opts.guestUserId, seat: 1, isBot: false },
    });
    await mirrorTurns(tx, match.id, 1, round.index, round.questionIds);
    const statusUpdate = await tx.match.updateMany({
      where: { id: match.id, status: "WAITING" },
      data: { status: "PLAYING" },
    });
    if (statusUpdate.count !== 1) fail("وضعیت دوئل عوض شد", 409);
  }, TX_OPTS);

  const questions = await questionsForSeatRound(match.id, 1, round.index);
  const category = await prisma.category.findUnique({
    where: { id: round.categoryId },
    select: { titleFa: true },
  });

  return {
    matchId: match.id,
    kind: match.kind,
    status: "PLAYING" as MatchStatus,
    ruleVersion: TACTICAL_RULE,
    seat: 1,
    step: "play" as const,
    questionCount: TACTICAL_Q_PER_ROUND,
    questions,
    secondsPerQuestion: 15,
    roundLabel: `راند ${round.index + 1} · ${category?.titleFa ?? "دسته حریف"}`,
  };
}

async function categoryMissionEventsForSeat(matchId: string, seat: number) {
  // Attribute corrects to the round's picked category (not multi-tag Q links).
  const rounds = await prisma.matchRound.findMany({
    where: { matchId },
    select: {
      index: true,
      status: true,
      goalSeat: true,
      category: { select: { slug: true } },
    },
    orderBy: { index: "asc" },
  });
  const categoryCorrectBySlug: Record<string, number> = {};
  const categoryRoundWinsBySlug: Record<string, number> = {};

  for (const round of rounds) {
    const slug = round.category.slug;
    const { from, to } = roundSpan(round.index);
    const correct = await prisma.matchTurn.count({
      where: {
        matchId,
        seat,
        isCorrect: true,
        questionIndex: { gte: from, lt: to },
      },
    });
    if (correct > 0) {
      categoryCorrectBySlug[slug] = (categoryCorrectBySlug[slug] ?? 0) + correct;
    }
    if (round.status === "SCORED" && round.goalSeat === seat) {
      categoryRoundWinsBySlug[slug] = (categoryRoundWinsBySlug[slug] ?? 0) + 1;
    }
  }

  const categoryCorrect = Object.values(categoryCorrectBySlug).reduce((a, b) => a + b, 0);
  const categoryRoundWin = Object.values(categoryRoundWinsBySlug).reduce((a, b) => a + b, 0);
  return {
    categoryCorrectBySlug,
    categoryRoundWinsBySlug,
    categoryCorrect,
    categoryRoundWin,
  };
}

async function missionsAfterComplete(matchId: string, actorUserId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { kind: true },
  });
  const ranked = match?.kind === "RANKED_DUEL";
  const players = await prisma.matchPlayer.findMany({ where: { matchId } });
  const topScore = Math.max(0, ...players.map((p) => p.score));
  let touched: string[] = [];
  for (const player of players) {
    if (!player.userId || player.isBot) continue;
    const correct = await prisma.matchTurn.count({
      where: { matchId, seat: player.seat, isCorrect: true },
    });
    const categoryEvents = await categoryMissionEventsForSeat(matchId, player.seat);
    const won =
      ranked &&
      player.score === topScore &&
      players.some((o) => !o.isBot && o.seat !== player.seat && o.score < topScore);
    const bumped = await bumpMissions(player.userId, {
      classicMatch: 0,
      rankedMatch: ranked ? 1 : 0,
      rankedWin: won ? 1 : 0,
      tacticalMatch: 1,
      correctAnswers: correct,
      ...categoryEvents,
    });
    if (player.userId === actorUserId) touched = bumped.touched;
    await syncUserLevel(player.userId);
  }
  return touched;
}

export async function submitTacticalAnswer(opts: {
  matchId: string;
  userId: string;
  questionIndex: number;
  selectedKey: string;
  timeMs: number | null;
}) {
  const selectedKey = opts.selectedKey.toUpperCase();
  if (!KEYS.has(selectedKey) && selectedKey !== "TIMEOUT") fail("گزینه نامعتبر", 400);

  invalidateMyDuelsCache(opts.userId);

  // Answer path skips roundOffers — mid-round feedback must stay snappy.
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      tactic: true,
      players: true,
      rounds: { orderBy: { index: "asc" as const } },
    },
  });
  if (!match || !isDuelKind(match.kind) || !isTacticalRule(match.ruleVersion) || !match.tactic) {
    fail("دوئل تاکتیک پیدا نشد", 404);
  }
  if (match.status !== "PLAYING" && match.status !== "YOUR_TURN") {
    fail("الان نوبت پاسخ این دوئل نیست", 400);
  }
  const me = match.players.find((p) => p.userId === opts.userId && !p.isBot);
  if (!me) fail("دسترسی نداری", 403);
  if (match.tactic.phase !== "PLAY" || match.tactic.actorSeat !== me.seat) {
    fail("نوبت این راند برای تو نیست", 400);
  }

  const { from, to } = roundSpan(match.tactic.roundIndex);
  if (opts.questionIndex < from || opts.questionIndex >= to) {
    fail("این سؤال مال راند فعلی نیست", 400);
  }

  const turn = await prisma.matchTurn.findUnique({
    where: {
      matchId_seat_questionIndex: {
        matchId: match.id,
        seat: me.seat,
        questionIndex: opts.questionIndex,
      },
    },
    select: { id: true, questionId: true, answeredAt: true },
  });
  if (!turn) fail("سؤال پیدا نشد", 404);
  if (turn.answeredAt) fail("قبلاً پاسخ داده شده", 409);

  const question = await prisma.question.findUnique({
    where: { id: turn.questionId },
    select: { correctKey: true },
  });
  if (!question) fail("بانک سؤال ناقص", 500);

  const round = match.rounds.find((r) => r.index === match.tactic!.roundIndex);
  if (!round) fail("راند پیدا نشد", 500);

  const timedOut = selectedKey === "TIMEOUT";
  const isCorrect = !timedOut && selectedKey === question.correctKey;
  const goalsYou = me.score;
  const goalsOpp = match.players.find((p) => p.seat !== me.seat)?.score ?? 0;

  // Short interactive tx only — advanceAfterRound hits config/offers and
  // blows the interactive timeout on remote Postgres.
  const claimed = await prisma.$transaction(
    async (tx) => {
      const updated = await tx.matchTurn.updateMany({
        where: { id: turn.id, answeredAt: null },
        data: {
          selectedKey: timedOut ? null : selectedKey,
          isCorrect,
          answeredAt: new Date(),
          timeMs: opts.timeMs,
        },
      });
      if (updated.count === 0) return { conflict: true as const };

      const seatTurns = await tx.matchTurn.findMany({
        where: {
          matchId: match.id,
          seat: me.seat,
          questionIndex: { gte: from, lt: to },
          answeredAt: { not: null },
        },
        select: { isCorrect: true },
      });
      const answered = seatTurns.length;
      const roundCorrect = seatTurns.filter((t) => t.isCorrect).length;

      if (me.userId) {
        await bumpCategoryAttempt(tx, me.userId, round.categoryId, isCorrect);
      }

      return {
        conflict: false as const,
        answered,
        roundCorrect,
        roundScore: roundCorrect * 100,
      };
    },
    TX_OPTS,
  );

  if (claimed.conflict) fail("قبلاً پاسخ داده شده", 409);

  const advancedBundle =
    claimed.answered >= TACTICAL_Q_PER_ROUND
      ? await (async () => {
          const [deadlineAt, balance] = await Promise.all([
            handoffDeadline(),
            loadBalanceConfig(),
          ]);
          const advanced = await advanceAfterRound(
            prisma,
            { ...match, roundOffers: [] } as TacticMatch,
            me.seat,
            match.tactic!.roundIndex,
            { deadlineAt, balance },
          );
          const meRow = await prisma.matchPlayer.findUnique({
            where: { id: me.id },
            select: { score: true },
          });
          return {
            step: advanced.step,
            roundResult: advanced.result,
            completed: advanced.step === "done",
            myGoals: meRow?.score ?? goalsYou,
          };
        })()
      : null;

  const result = {
    step: (advancedBundle?.step ?? "play") as "play" | "pick" | "wait" | "done",
    roundResult: advancedBundle?.roundResult ?? null,
    completed: advancedBundle?.completed ?? false,
    myGoals: advancedBundle?.myGoals ?? goalsYou,
    roundScore: claimed.roundScore,
  };

  // Fast path: mid-round answers skip offers / rematch / reward fan-out.
  if (result.step === "play") {
    return {
      isCorrect,
      correctKey: question.correctKey,
      score: result.roundScore,
      myGoals: goalsYou,
      oppGoals: goalsOpp,
      seatDone: false,
      nextStep: "play" as const,
      roundCall: null,
      roundCorrectMine: result.roundScore / 100,
      roundCorrectOpp: null,
      categoryTitle: null,
      offers: [],
      matchStatus: "PLAYING" as const,
      waitingForOpponent: false,
      completed: false,
      rewards: null,
      elo: null,
      missionsTouched: [] as string[],
      correctCount: undefined,
    };
  }

  const [tacticNow, players, scoredRound] = await Promise.all([
    prisma.matchTactic.findUnique({
      where: { matchId: match.id },
      select: { roundIndex: true, phase: true },
    }),
    prisma.matchPlayer.findMany({
      where: { matchId: match.id },
      select: { id: true, seat: true, score: true },
    }),
    result.roundResult != null
      ? prisma.matchRound.findUnique({
          where: {
            matchId_index: { matchId: match.id, index: match.tactic.roundIndex },
          },
          include: { category: { select: { titleFa: true } } },
        })
      : Promise.resolve(null),
  ]);

  const offers =
    result.step === "pick" && tacticNow
      ? await offersFor(match.id, tacticNow.roundIndex, opts.userId)
      : [];

  let rewards: RewardBundle | null = null;
  let missionsTouched: string[] = [];
  let correctCount: number | undefined;
  let elo: TacticalElo | null = null;
  if (result.completed) {
    const ranked = match.kind === "RANKED_DUEL";
    const [balance, counted, meRated] = await Promise.all([
      loadBalanceConfig(),
      prisma.matchTurn.count({
        where: { matchId: match.id, seat: me.seat, isCorrect: true },
      }),
      prisma.matchPlayer.findUnique({
        where: { id: me.id },
        select: { ratingBefore: true, ratingDelta: true },
      }),
    ]);
    correctCount = counted;
    const flags = await resolveDuelEconomyFlags({
      userId: opts.userId,
      kind: match.kind,
      isPrivate: match.isPrivate,
      cfg: balance,
    });
    rewards = duelSeatRewards(counted, balance, flags);
    missionsTouched = await missionsAfterComplete(match.id, opts.userId);
    if (
      ranked &&
      typeof meRated?.ratingBefore === "number" &&
      typeof meRated.ratingDelta === "number"
    ) {
      const oppRated = players.find((p) => p.seat !== me.seat);
      const oppRow = oppRated
        ? await prisma.matchPlayer.findUnique({
            where: { id: oppRated.id },
            select: { ratingBefore: true, ratingDelta: true },
          })
        : null;
      elo = {
        before: meRated.ratingBefore,
        delta: meRated.ratingDelta,
        after: meRated.ratingBefore + meRated.ratingDelta,
        opponentBefore: oppRow?.ratingBefore ?? 0,
        opponentDelta: oppRow?.ratingDelta ?? 0,
      };
    }
  }

  const myGoals = players.find((p) => p.seat === me.seat)?.score ?? result.myGoals;
  const oppGoalsNow = players.find((p) => p.seat !== me.seat)?.score ?? goalsOpp;

  return {
    isCorrect,
    correctKey: question.correctKey,
    score: result.roundScore,
    myGoals,
    oppGoals: oppGoalsNow,
    seatDone: true,
    nextStep: result.step,
    roundCall: roundCallFor(me.seat, result.roundResult),
    roundCorrectMine:
      scoredRound == null
        ? result.roundScore / 100
        : me.seat === 0
          ? (scoredRound.correct0 ?? result.roundScore / 100)
          : (scoredRound.correct1 ?? result.roundScore / 100),
    roundCorrectOpp:
      scoredRound == null
        ? null
        : me.seat === 0
          ? scoredRound.correct1
          : scoredRound.correct0,
    categoryTitle: scoredRound?.category.titleFa ?? null,
    offers,
    matchStatus: result.completed ? "COMPLETED" : result.step === "wait" ? "WAITING" : "PLAYING",
    waitingForOpponent: result.step === "wait",
    completed: result.completed,
    rewards,
    elo,
    missionsTouched,
    correctCount,
  };
}

export async function getTacticalPlayState(opts: { matchId: string; userId: string }) {
  await advanceDueTacticalBots(1, opts.matchId);
  await maybeAutoBot(opts.matchId);

  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      ...matchInclude,
      players: {
        include: {
          user: { select: { displayName: true, avatarKey: true, ratingClassic: true } },
          botPersona: { select: { displayName: true, avatarKey: true, avatarUrl: true } },
        },
      },
    },
  });
  if (!match || !isDuelKind(match.kind) || !isTacticalRule(match.ruleVersion) || !match.tactic) {
    fail("دوئل پیدا نشد", 404);
  }

  let status = match.status;
  if (
    match.deadlineAt &&
    match.deadlineAt.getTime() < Date.now() &&
    (status === "WAITING" || status === "YOUR_TURN" || status === "CREATED")
  ) {
    const target = nextStatus(status, { type: "EXPIRE" });
    await prisma.match.updateMany({
      where: { id: match.id, status },
      data: { status: target },
    });
    status = target;
  }

  const me = match.players.find((p) => p.userId === opts.userId);
  if (!me) fail("دسترسی نداری", 403);

  const tactic = match.tactic;
  const actorIsMe = tactic.actorSeat === me.seat && tactic.phase !== "DONE" && status !== "COMPLETED";
  const step =
    status === "COMPLETED" || tactic.phase === "DONE"
      ? "done"
      : !actorIsMe
        ? "wait"
        : tactic.phase === "PICK"
          ? "pick"
          : "play";

  const round = match.rounds.find((r) => r.index === tactic.roundIndex);
  const categoryTitle = round
    ? (
        await prisma.category.findUnique({
          where: { id: round.categoryId },
          select: { titleFa: true },
        })
      )?.titleFa
    : null;

  let questions: TacticalQuestion[] = [];
  let nextIndex: number | null = null;
  if (step === "play") {
    const { from, to } = roundSpan(tactic.roundIndex);
    if (round && !match.players.some((p) => p.seat === me.seat && p.isBot)) {
      const have = await prisma.matchTurn.count({
        where: { matchId: match.id, seat: me.seat, questionIndex: { gte: from, lt: to } },
      });
      if (have < TACTICAL_Q_PER_ROUND && round.pickerSeat !== me.seat) {
        await prisma.$transaction(
          (tx) => mirrorTurns(tx, match.id, me.seat, tactic.roundIndex, round.questionIds),
          TX_OPTS,
        );
      }
    }
    const built = await questionsForSeatRound(match.id, me.seat, tactic.roundIndex);
    questions = built;
    const turns = await prisma.matchTurn.findMany({
      where: { matchId: match.id, seat: me.seat, questionIndex: { gte: from, lt: to } },
      orderBy: { questionIndex: "asc" },
    });
    const unanswered = turns.findIndex((t) => !t.answeredAt);
    nextIndex = unanswered >= 0 ? unanswered : null;
  }

  const offers = step === "pick" ? await offersFor(match.id, tactic.roundIndex, opts.userId) : [];
  const config = await getGameConfig();
  const waitedSec = Math.floor((Date.now() - match.updatedAt.getTime()) / 1000);
  // Open tactical (friendly or ranked) gets inconspicuous bot fallback after ETA.
  const botEtaSeconds =
    status === "WAITING" && !match.isPrivate && !match.isBotMatch
      ? Math.max(0, config.friendlyBotAfterSeconds - waitedSec)
      : null;

  const myTurns = await prisma.matchTurn.findMany({
    where: { matchId: match.id, seat: me.seat },
    orderBy: { questionIndex: "asc" },
  });
  const { from: roundFrom, to: roundTo } = roundSpan(tactic.roundIndex);
  const correctCount = myTurns.filter(
    (t) =>
      t.isCorrect &&
      t.questionIndex >= roundFrom &&
      t.questionIndex < roundTo,
  ).length;
  const goals = { you: me.score, opp: match.players.find((p) => p.seat !== me.seat)?.score ?? 0 };

  const scoredRounds =
    status === "COMPLETED" || tactic.phase === "DONE"
      ? await prisma.matchRound.findMany({
          where: { matchId: match.id, status: "SCORED" },
          include: { category: { select: { titleFa: true, slug: true } } },
          orderBy: { index: "asc" },
        })
      : [];
  const rounds = scoredRounds.map((row) => {
    const correct0 = row.correct0 ?? 0;
    const correct1 = row.correct1 ?? 0;
    return {
      index: row.index,
      categoryTitle: row.category.titleFa,
      categorySlug: row.category.slug,
      correct0,
      correct1,
      correctYou: me.seat === 0 ? correct0 : correct1,
      correctOpp: me.seat === 0 ? correct1 : correct0,
      goalSeat: row.goalSeat,
      youWon: row.goalSeat === me.seat,
      draw: row.goalSeat == null,
    };
  });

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
    step,
    offers,
    roundIndex: tactic.roundIndex,
    roundLabel:
      step === "pick"
        ? `راند ${tactic.roundIndex + 1} · انتخاب تو`
        : `راند ${tactic.roundIndex + 1} · ${categoryTitle ?? "دسته"}`,
    categoryTitle,
    goals,
    seat: me.seat,
    finished: status === "COMPLETED" || me.finished,
    score: me.score,
    correctCount,
    nextIndex,
    canPlay: step === "pick" || (step === "play" && nextIndex !== null),
    waitingForOpponent: step === "wait",
    friendlyBotAfterSeconds: config.friendlyBotAfterSeconds,
    botEtaSeconds,
    secondsPerQuestion: 15,
    questions,
    elo:
      status === "COMPLETED" && match.kind === "RANKED_DUEL" && me.ratingBefore != null && me.ratingDelta != null
        ? {
            before: me.ratingBefore,
            delta: me.ratingDelta,
            after: me.ratingBefore + me.ratingDelta,
          }
        : null,
    rounds,
    players: match.players.map((p) => {
      const persona = p.botPersona;
      const tier: BotTierId | null = isBotTierId(p.botTier) ? p.botTier : null;
      return {
        seat: p.seat,
        isBot: false,
        botTier: null,
        botPersonaId: null,
        avatarKey: resolveAvatarKey(
          p.user?.avatarKey ?? persona?.avatarKey ?? null,
          p.userId ?? persona?.displayName ?? `seat-${p.seat}`,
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
        ratingBefore: null,
        ratingDelta: null,
        score: p.score,
      };
    }),
    myTurns: myTurns.map((t) => ({
      questionIndex: t.questionIndex,
      answeredAt: t.answeredAt,
      isCorrect: t.answeredAt ? t.isCorrect : null,
      selectedKey: t.selectedKey,
    })),
    tactical: {
      step,
      roundIndex: tactic.roundIndex,
      goalsYou: goals.you,
      goalsOpp: goals.opp,
      offers,
      rounds,
    },
  };
}

async function maybeAutoBot(matchId: string) {
  const config = await getGameConfig();
  const cutoff = new Date(Date.now() - config.friendlyBotAfterSeconds * 1000);
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { players: true, tactic: true },
  });
  if (!match || !isTacticalRule(match.ruleVersion) || match.isPrivate || match.isBotMatch) return;
  if (match.status !== "WAITING" || !match.tactic || match.tactic.actorSeat !== 1) return;
  if (match.players.some((p) => p.seat === 1)) return;
  if (match.updatedAt > cutoff) return;
  const host = match.players.find((p) => p.seat === 0);
  if (!host?.userId) return;
  try {
    await runTacticalBotFill({ matchId, hostUserId: host.userId });
  } catch {
    /* concurrent join */
  }
}

async function advanceTacticalBot(matchId: string) {
  for (let step = 0; step < 4; step++) {
    const match = await loadMatch(matchId);
    if (!match.tactic || match.tactic.phase === "DONE" || match.status === "COMPLETED") return;
    const actor = match.players.find((p) => p.seat === match.tactic!.actorSeat);
    if (!actor?.isBot) return;
    if (match.tactic.phase === "PICK") {
      await botPick(match);
    } else {
      await botPlay(match);
    }
  }
}

async function botPick(match: TacticMatch) {
  const roundIndex = match.tactic!.roundIndex;
  await ensureOffers(prisma, match.id, roundIndex, usedCategoryIds(match));
  const offers = await prisma.matchRoundOffer.findMany({
    where: { matchId: match.id, roundIndex },
  });
  const choice = offers[Math.floor(Math.random() * offers.length)];
  if (!choice) fail("گزینهٔ حریف آماده نیست", 500);
  const sampled = await sampleRoundQuestions(choice.categoryId, usedQuestionIds(match));
  const { from } = roundSpan(roundIndex);
  await prisma.$transaction(async (tx) => {
    const locked = await tx.matchTactic.updateMany({
      where: { matchId: match.id, phase: "PICK", actorSeat: 1, roundIndex },
      data: { phase: "PLAY" },
    });
    if (locked.count !== 1) return;
    await tx.matchRound.create({
      data: {
        matchId: match.id,
        index: roundIndex,
        pickerSeat: 1,
        categoryId: choice.categoryId,
        questionIds: sampled.questions.map((q) => q.id),
      },
    });
    await tx.matchTurn.createMany({
      data: sampled.questions.map((q, offset) => ({
        matchId: match.id,
        seat: 1,
        questionIndex: from + offset,
        questionId: q.id,
      })),
    });
  }, TX_OPTS);
}

async function botPlay(match: TacticMatch) {
  const roundIndex = match.tactic!.roundIndex;
  const round = match.rounds.find((r) => r.index === roundIndex);
  if (!round) return;
  const { from } = roundSpan(roundIndex);
  const existing = await prisma.matchTurn.findMany({
    where: {
      matchId: match.id,
      seat: 1,
      questionIndex: { gte: from, lt: from + TACTICAL_Q_PER_ROUND },
    },
  });
  if (existing.length < TACTICAL_Q_PER_ROUND) {
    await prisma.$transaction(
      (tx) => mirrorTurns(tx, match.id, 1, roundIndex, round.questionIds),
      TX_OPTS,
    );
  }
  const turns = await prisma.matchTurn.findMany({
    where: {
      matchId: match.id,
      seat: 1,
      questionIndex: { gte: from, lt: from + TACTICAL_Q_PER_ROUND },
    },
    orderBy: { questionIndex: "asc" },
  });
  const pending = turns.filter((t) => !t.answeredAt);
  if (!pending.length) {
    const [deadlineAt, balance] = await Promise.all([handoffDeadline(), loadBalanceConfig()]);
    await advanceAfterRound(prisma, match, 1, roundIndex, { deadlineAt, balance });
    return;
  }

  const bot = match.players.find((p) => p.seat === 1 && p.isBot);
  const config = await getGameConfig();
  const knobs = pickBotTierKnobs(config);
  const tier: BotTierId = isBotTierId(bot?.botTier) ? bot!.botTier : "FAIR";
  const persona = bot?.botPersonaId
    ? await prisma.botPersona.findUnique({ where: { id: bot.botPersonaId } })
    : null;
  const questions = await prisma.question.findMany({
    where: { id: { in: pending.map((t) => t.questionId) } },
    select: { id: true, correctKey: true },
  });
  const correctById = new Map(questions.map((q) => [q.id, q.correctKey]));
  const sim = simulateBotAnswers({
    questionIds: pending.map((t) => t.questionId),
    correctById,
    tier,
    knobs,
    accuracyPctOverride: persona?.accuracyPct ?? null,
  });

  await prisma.$transaction(
    async (tx) => {
      for (let i = 0; i < pending.length; i++) {
        const turn = pending[i]!;
        const answer = sim.answers[i]!;
        await tx.matchTurn.updateMany({
          where: { id: turn.id, answeredAt: null },
          data: {
            selectedKey: answer.selectedKey,
            isCorrect: answer.isCorrect,
            answeredAt: new Date(),
            timeMs: answer.timeMs,
          },
        });
      }
    },
    TX_OPTS,
  );
  const [deadlineAt, balance] = await Promise.all([handoffDeadline(), loadBalanceConfig()]);
  await advanceAfterRound(prisma, match, 1, roundIndex, { deadlineAt, balance });
}

export async function runTacticalBotFill(opts: { matchId: string; hostUserId: string }) {
  invalidateMyDuelsCache(opts.hostUserId);
  const match = await loadMatch(opts.matchId);
  const host = match.players.find((p) => p.seat === 0);
  if (!host || host.userId !== opts.hostUserId) fail("فقط میزبان می‌تواند جستجوی سریع بزند", 403);
  if (match.players.some((p) => p.seat === 1 && !p.isBot)) fail("حریف از قبل نشسته", 409);

  if (!match.players.some((p) => p.seat === 1)) {
    if (match.status !== "WAITING" || match.tactic?.actorSeat !== 1) {
      fail("فقط در انتظار حریف می‌توان جستجوی سریع زد", 400);
    }
    const hostUser = await prisma.user.findUnique({
      where: { id: opts.hostUserId },
      select: { level: true, ratingClassic: true },
    });
    const config = await getGameConfig();
    const knobs = pickBotTierKnobs(config);
    const botTier = selectBotTier(
      { level: hostUser?.level ?? 1, ratingClassic: hostUser?.ratingClassic ?? 1000 },
      knobs,
    );
    const persona = await pickActiveBotPersona(botTier);
    await prisma.$transaction(async (tx) => {
      await tx.matchPlayer.create({
        data: {
          matchId: match.id,
          userId: null,
          seat: 1,
          isBot: true,
          botTier,
          botPersonaId: persona?.id ?? null,
        },
      });
      await tx.match.updateMany({
        where: { id: match.id, status: "WAITING" },
        data: { isBotMatch: true, status: "YOUR_TURN" },
      });
    }, TX_OPTS);
  }

  await advanceTacticalBot(match.id);
  const fresh = await prisma.match.findUnique({
    where: { id: match.id },
    include: { players: true },
  });
  const hostScore = fresh?.players.find((p) => p.seat === 0)?.score ?? 0;
  return {
    matchId: match.id,
    status: (fresh?.status ?? "YOUR_TURN") as MatchStatus,
    ruleVersion: TACTICAL_RULE,
    isBotMatch: true,
    continued: fresh?.status !== "COMPLETED",
    hostScore,
    botScore: fresh?.players.find((p) => p.seat === 1)?.score ?? 0,
  };
}

export async function advanceDueTacticalBots(limit = 10, matchId?: string) {
  const due = await prisma.match.findMany({
    where: {
      ...(matchId ? { id: matchId } : {}),
      ruleVersion: TACTICAL_RULE,
      isBotMatch: true,
      status: { in: ["PLAYING", "YOUR_TURN", "WAITING"] },
      tactic: { actorSeat: 1, phase: { in: ["PICK", "PLAY"] } },
    },
    select: { id: true },
    take: limit,
  });
  let n = 0;
  for (const row of due) {
    try {
      await advanceTacticalBot(row.id);
      n += 1;
    } catch {
      /* ignore races */
    }
  }
  return n;
}
