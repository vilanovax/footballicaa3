import { MatchKind, MatchStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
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
import { getGameConfig } from "@/lib/game-config";
import { invalidateMyDuelsCache } from "./cache";
import { isDuelKind, maxActiveDuelsForLevel } from "./transitions";

export const CATEGORY_RIVAL_RULE = "category-rival-v1";
export const CATEGORY_RIVAL_Q = 10;
export const CATEGORY_RIVAL_OFFERS = 3;
export const CATEGORY_RIVAL_MIN_CATEGORIES = 3;

const TX_OPTS = { maxWait: 25_000, timeout: 45_000 } as const;
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function isCategoryRivalRule(rule: string | null | undefined) {
  return (rule ?? "").startsWith("category-rival");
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

export type RivalOffer = {
  id: string;
  slug: string;
  titleFa: string;
  correctCount: number;
  attemptCount: number;
  roundsWon: number;
};

async function eligibleCategoryIds(opts: {
  market: ContentMarket;
  locale: string;
}) {
  const grouped = await prisma.questionCategory.groupBy({
    by: ["categoryId"],
    where: {
      category: {
        isActive: true,
        allowedLocales: { has: opts.locale },
        ...(opts.market === "GLOBAL" ? { scope: "GLOBAL" } : {}),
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
    .filter((row) => row._count.questionId >= CATEGORY_RIVAL_Q)
    .map((row) => row.categoryId);
}

async function ensureOffers(
  matchId: string,
  market: ContentMarket,
  locale: string,
) {
  const existing = await prisma.matchRoundOffer.count({
    where: { matchId, roundIndex: 0 },
  });
  if (existing >= CATEGORY_RIVAL_OFFERS) return;

  const ids = await eligibleCategoryIds({ market, locale });
  if (ids.length < CATEGORY_RIVAL_OFFERS) {
    fail(
      `برای دربی دسته حداقل ${CATEGORY_RIVAL_OFFERS} دسته با ${CATEGORY_RIVAL_Q} سؤال لازم است`,
      400,
    );
  }
  const picked = pickRandom(ids, CATEGORY_RIVAL_OFFERS);
  await prisma.matchRoundOffer.createMany({
    data: picked.map((categoryId) => ({ matchId, roundIndex: 0, categoryId })),
    skipDuplicates: true,
  });
}

async function offersFor(matchId: string, userId: string | null): Promise<RivalOffer[]> {
  const rows = await prisma.matchRoundOffer.findMany({
    where: { matchId, roundIndex: 0 },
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

async function sampleCategoryQuestions(categoryId: string) {
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { id: true, slug: true, titleFa: true },
  });
  if (!category) fail("دسته پیدا نشد", 404);
  const pool = await findPlayableQuestions({
    market: "IR",
    locale: "fa",
    categorySlugs: [category.slug],
    template: "CLASSIC_MCQ",
    take: poolTakeFor(60),
  });
  if (pool.length < CATEGORY_RIVAL_Q) {
    fail(`سؤال کافی در «${category.titleFa}» نیست`, 400);
  }
  return {
    category,
    questions: pickRandom(pool, CATEGORY_RIVAL_Q),
  };
}

function toClientQuestions(rows: PlayableQuestion[]) {
  return rows.map((q, index) => toClientQuestion(q, index));
}

/**
 * Friendly category derby: host picks one of 3 categories, then both play
 * the same 10 questions from that category. Score = correct × 100.
 */
export async function createCategoryRivalDuel(opts: {
  hostUserId: string;
  hostLevel: number;
  market?: ContentMarket;
  locale?: string;
  isPrivate?: boolean;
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

  const market = parseMarket(opts.market);
  const locale = parseLocale(opts.locale ?? "fa");
  const pool = await eligibleCategoryIds({ market, locale });
  if (pool.length < CATEGORY_RIVAL_MIN_CATEGORIES) {
    fail(
      `برای دربی دسته حداقل ${CATEGORY_RIVAL_MIN_CATEGORIES} دسته با سؤال کافی لازم است`,
      400,
    );
  }

  const inviteCode = await allocateInviteCode();
  const deadlineAt = new Date(
    Date.now() + config.secondPlayerDeadlineHours * 60 * 60 * 1000,
  );
  const privateMatch = opts.isPrivate === true;

  const match = await prisma.match.create({
    data: {
      kind: "FRIENDLY_DUEL",
      status: "PLAYING",
      ruleVersion: CATEGORY_RIVAL_RULE,
      questionCount: CATEGORY_RIVAL_Q,
      deadlineAt,
      isBotMatch: false,
      isPrivate: privateMatch,
      inviteCode,
      players: { create: { userId: opts.hostUserId, seat: 0, isBot: false } },
    },
  });

  await ensureOffers(match.id, market, locale);
  const offers = await offersFor(match.id, opts.hostUserId);

  return {
    matchId: match.id,
    kind: match.kind as MatchKind,
    status: match.status as MatchStatus,
    ruleVersion: CATEGORY_RIVAL_RULE,
    deadlineAt,
    deadlineHours: config.secondPlayerDeadlineHours,
    market,
    locale,
    seat: 0,
    inviteCode,
    isPrivate: privateMatch,
    step: "pick" as const,
    offers,
    questions: [] as ReturnType<typeof toClientQuestions>,
    secondsPerQuestion: 15,
    questionCount: CATEGORY_RIVAL_Q,
    roundLabel: "دربی دسته · انتخاب زمین",
    categoryTitle: null as string | null,
  };
}

export async function pickCategoryRivalCategory(opts: {
  matchId: string;
  userId: string;
  categoryId: string;
}) {
  invalidateMyDuelsCache(opts.userId);

  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: true,
      rounds: true,
      roundOffers: { where: { roundIndex: 0 } },
      turns: { where: { seat: 0 }, take: 1 },
    },
  });
  if (!match || !isDuelKind(match.kind) || !isCategoryRivalRule(match.ruleVersion)) {
    fail("دربی دسته پیدا نشد", 404);
  }
  if (match.status !== "PLAYING" && match.status !== "YOUR_TURN") {
    fail("الان نوبت انتخاب دسته نیست", 400);
  }
  const me = match.players.find((p) => p.userId === opts.userId && !p.isBot);
  if (!me || me.seat !== 0) fail("فقط میزبان دسته را انتخاب می‌کند", 403);
  if (match.rounds.length > 0 || match.turns.length > 0) {
    fail("دسته قبلاً قفل شده", 409);
  }
  const offered = match.roundOffers.some((o) => o.categoryId === opts.categoryId);
  if (!offered) fail("این دسته در پیشنهادها نیست", 400);

  const { category, questions } = await sampleCategoryQuestions(opts.categoryId);
  const questionIds = questions.map((q) => q.id);

  await prisma.$transaction(async (tx) => {
    await tx.matchRound.create({
      data: {
        matchId: match.id,
        index: 0,
        pickerSeat: 0,
        categoryId: category.id,
        status: "OPEN",
        questionIds,
      },
    });
    await tx.matchTurn.createMany({
      data: questionIds.map((questionId, index) => ({
        matchId: match.id,
        seat: 0,
        questionIndex: index,
        questionId,
      })),
    });
  }, TX_OPTS);

  return {
    matchId: match.id,
    kind: match.kind,
    status: match.status,
    ruleVersion: CATEGORY_RIVAL_RULE,
    seat: 0,
    step: "play" as const,
    categoryId: category.id,
    categoryTitle: category.titleFa,
    categorySlug: category.slug,
    questionCount: CATEGORY_RIVAL_Q,
    questions: toClientQuestions(questions),
    secondsPerQuestion: 15,
    roundLabel: `دربی · ${category.titleFa}`,
  };
}

export async function bumpCategoryRivalAttempt(
  userId: string,
  matchId: string,
  isCorrect: boolean,
) {
  const round = await prisma.matchRound.findUnique({
    where: { matchId_index: { matchId, index: 0 } },
    select: { categoryId: true },
  });
  if (!round) return;
  await prisma.playerCategoryStat.upsert({
    where: { userId_categoryId: { userId, categoryId: round.categoryId } },
    create: {
      userId,
      categoryId: round.categoryId,
      attemptCount: 1,
      correctCount: isCorrect ? 1 : 0,
    },
    update: {
      attemptCount: { increment: 1 },
      correctCount: { increment: isCorrect ? 1 : 0 },
    },
  });
}

export async function categoryRivalMissionEvents(matchId: string, seat: number) {
  const round = await prisma.matchRound.findUnique({
    where: { matchId_index: { matchId, index: 0 } },
    include: { category: { select: { slug: true } } },
  });
  if (!round) {
    return {
      categoryCorrect: 0,
      categoryCorrectBySlug: {} as Record<string, number>,
      categoryRoundWin: 0,
      categoryRoundWinsBySlug: {} as Record<string, number>,
    };
  }

  const player = await prisma.matchPlayer.findFirst({
    where: { matchId, seat },
    select: { userId: true },
  });
  const correct = await prisma.matchTurn.count({
    where: { matchId, seat, isCorrect: true },
  });
  const opp = await prisma.matchTurn.count({
    where: { matchId, seat: seat === 0 ? 1 : 0, isCorrect: true },
  });
  const won = correct > opp;

  if (player?.userId) {
    await prisma.playerCategoryStat.upsert({
      where: {
        userId_categoryId: { userId: player.userId, categoryId: round.categoryId },
      },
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

  const slug = round.category.slug;
  return {
    categoryCorrect: correct,
    categoryCorrectBySlug: correct > 0 ? { [slug]: correct } : {},
    categoryRoundWin: won ? 1 : 0,
    categoryRoundWinsBySlug: won ? { [slug]: 1 } : {},
  };
}

/** Pick phase only — once category is locked, classic getDuelPlayState handles play. */
export async function getCategoryRivalPickState(opts: {
  matchId: string;
  userId: string;
}) {
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: true,
      rounds: { where: { index: 0 }, take: 1 },
    },
  });
  if (!match || !isDuelKind(match.kind) || !isCategoryRivalRule(match.ruleVersion)) {
    fail("دربی دسته پیدا نشد", 404);
  }
  if (match.rounds.length > 0) {
    return null;
  }

  const me = match.players.find((p) => p.userId === opts.userId && !p.isBot);
  if (!me) fail("دسترسی نداری", 403);
  if (me.seat !== 0) fail("میزبان هنوز دسته را انتخاب نکرده", 400);

  const offers = await offersFor(match.id, opts.userId);
  const config = await getGameConfig();
  return {
    match: {
      id: match.id,
      kind: match.kind,
      status: match.status,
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
    finished: false,
    score: 0,
    correctCount: 0,
    nextIndex: null,
    canPlay: false,
    waitingForOpponent: false,
    step: "pick" as const,
    offers,
    questions: [],
    secondsPerQuestion: 15,
    roundLabel: "دربی دسته · انتخاب زمین",
    categoryTitle: null as string | null,
    categorySlug: null as string | null,
    players: match.players.map((p) => ({
      seat: p.seat,
      isBot: p.isBot,
      isYou: p.userId === opts.userId,
      finished: p.finished,
      displayName: "حریف",
      score: null as number | null,
    })),
    myTurns: [],
    elo: null,
    botEtaSeconds: null as number | null,
    friendlyBotAfterSeconds: config.friendlyBotAfterSeconds,
  };
}

export async function loadCategoryRivalMeta(matchId: string) {
  const round = await prisma.matchRound.findUnique({
    where: { matchId_index: { matchId, index: 0 } },
    include: { category: { select: { id: true, slug: true, titleFa: true } } },
  });
  if (!round) return null;
  return {
    categoryId: round.categoryId,
    categoryTitle: round.category.titleFa,
    categorySlug: round.category.slug,
  };
}
