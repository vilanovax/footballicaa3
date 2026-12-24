import type { MatchPlayer, MysteryHand, MysteryPuzzle, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { storeSeatRewards } from "@/lib/match-rewards";
import { getGameConfig } from "@/lib/game-config";
import { duelSeatRewards, loadBalanceConfig, soloRewards } from "@/lib/balance";
import { resolveDuelEconomyFlags } from "@/lib/reward-policy";
import { bumpMissions, syncUserLevel } from "@/lib/missions";
import { nextStatus } from "@/lib/duel/transitions";
import { parseClues, clueTypeLabel } from "./clues";
import { mysteryTables } from "./db";
import {
  freshSeatProgress,
  persistSeatProgress,
  readSeatProgress,
} from "./hand-state";
import { potentialScoreNow, scoreCorrectGuess } from "./scoring";
import {
  MYSTERY_CATEGORIES,
  MYSTERY_CLUE_COUNT,
  MYSTERY_PUZZLES_DAILY,
  MYSTERY_PUZZLES_PER_MATCH,
  MYSTERY_RULE,
  isMysteryDailyRule,
  isMysteryRule,
  type ClientMysteryPuzzleView,
  type MysteryPuzzleState,
  type MysteryRevealPayload,
  type MysterySeatProgress,
} from "./types";

function categoryTitle(slug: string): string {
  return MYSTERY_CATEGORIES.find((c) => c.slug === slug)?.titleFa ?? slug;
}

function pickRandom<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, n);
}

export async function assertMysterySoloEnabled() {
  const config = await getGameConfig();
  if (!config.mysteryPlayerSoloEnabled) {
    throw Object.assign(new Error("مود «من کی‌ام؟» الان خاموش است"), { status: 403 });
  }
  return config;
}

export async function assertMysteryDuelEnabled() {
  const config = await getGameConfig();
  if (!config.mysteryPlayerDuelEnabled) {
    throw Object.assign(new Error("دوئل «من کی‌ام؟» الان خاموش است"), { status: 403 });
  }
  return config;
}

type PuzzleWithPlayer = MysteryPuzzle & {
  footballer: {
    id: string;
    nameFa: string;
    nameEn: string | null;
    nationalityFa: string | null;
    positionFa: string | null;
    blurbFa: string | null;
    imageUrl: string | null;
    lookupKeys: string[];
  };
};

async function loadPuzzle(id: string): Promise<PuzzleWithPlayer | null> {
  const { mysteryPuzzle } = mysteryTables();
  return mysteryPuzzle.findUnique({
    where: { id },
    include: {
      footballer: {
        select: {
          id: true,
          nameFa: true,
          nameEn: true,
          nationalityFa: true,
          positionFa: true,
          blurbFa: true,
          imageUrl: true,
          lookupKeys: true,
        },
      },
    },
  });
}

function buildClientView(opts: {
  puzzle: MysteryPuzzle;
  state: MysteryPuzzleState;
  index: number;
  total: number;
  wrongPenalty: number;
}): ClientMysteryPuzzleView {
  const parsed = parseClues(opts.puzzle.clues);
  const clues = parsed.ok ? parsed.clues : [];
  const revealed = clues.slice(0, opts.state.cluesRevealed).map((c) => ({
    order: c.order,
    type: c.type,
    typeLabelFa: clueTypeLabel(c.type),
    textFa: c.textFa,
    baseScore: c.baseScore,
  }));
  const locked = clues.slice(opts.state.cluesRevealed).map((c) => ({
    order: c.order,
    baseScore: c.baseScore,
  }));

  return {
    index: opts.index,
    total: opts.total,
    categorySlug: opts.puzzle.categorySlug,
    categoryTitleFa: categoryTitle(opts.puzzle.categorySlug),
    difficulty: opts.puzzle.difficulty,
    cluesRevealed: opts.state.cluesRevealed,
    clueCount: MYSTERY_CLUE_COUNT,
    wrongGuesses: opts.state.wrongGuesses,
    potentialScore:
      opts.state.status === "ACTIVE"
        ? potentialScoreNow({
            cluesRevealed: opts.state.cluesRevealed,
            wrongGuesses: opts.state.wrongGuesses,
            wrongPenalty: opts.wrongPenalty,
            minimumCorrectScore: opts.puzzle.minimumCorrectScore,
          })
        : opts.state.score,
    wrongPenalty: opts.wrongPenalty,
    clues: revealed,
    locked,
    status: opts.state.status,
  };
}

function revealFromPuzzle(
  puzzle: PuzzleWithPlayer,
  state: MysteryPuzzleState,
): MysteryRevealPayload {
  return {
    nameFa: puzzle.footballer.nameFa,
    nameEn: puzzle.footballer.nameEn,
    nationalityFa: puzzle.footballer.nationalityFa,
    positionFa: puzzle.footballer.positionFa,
    blurbFa: puzzle.footballer.blurbFa,
    imageUrl: puzzle.footballer.imageUrl,
    score: state.score,
    cluesUsed: state.cluesRevealed,
    wrongGuesses: state.wrongGuesses,
    solved: state.status === "SOLVED",
  };
}

export async function pickMysteryPuzzlePool(opts?: {
  categorySlug?: string;
  difficulty?: string;
  take?: number;
}): Promise<{ id: string; footballerId: string; version: number }[]> {
  const where: Prisma.MysteryPuzzleWhereInput = {
    isPublished: true,
    status: "PUBLISHED",
    locale: "fa",
    footballer: { isActive: true },
  };
  if (opts?.categorySlug?.trim()) {
    where.categorySlug = opts.categorySlug.trim();
  }
  if (
    opts?.difficulty &&
    ["EASY", "MEDIUM", "HARD", "EXPERT", "LEGENDARY"].includes(opts.difficulty)
  ) {
    where.difficulty = opts.difficulty as Prisma.EnumQuestionDifficultyFilter["equals"];
  }

  const { mysteryPuzzle } = mysteryTables();
  const pool = await mysteryPuzzle.findMany({
    where,
    select: { id: true, footballerId: true, version: true },
    take: opts?.take ?? 80,
  });

  const seenPlayers = new Set<string>();
  const unique: typeof pool = [];
  for (const p of pool) {
    if (seenPlayers.has(p.footballerId)) continue;
    seenPlayers.add(p.footballerId);
    unique.push(p);
  }
  return unique;
}

export async function startMysterySolo(opts: {
  userId: string;
  categorySlug?: string;
  difficulty?: string;
  /** Override rule (e.g. mystery-daily-v1). */
  ruleVersion?: string;
  puzzleCount?: number;
}): Promise<{
  matchId: string;
  handId: string;
  puzzleCount: number;
  puzzle: ClientMysteryPuzzleView;
}> {
  const config = await assertMysterySoloEnabled();
  const unique = await pickMysteryPuzzlePool({
    categorySlug: opts.categorySlug,
    difficulty: opts.difficulty,
  });

  if (unique.length < 1) {
    throw Object.assign(new Error("معمای منتشرشده‌ای برای این فیلتر نیست"), { status: 400 });
  }

  const ruleVersion = opts.ruleVersion ?? MYSTERY_RULE;
  const targetCount = opts.puzzleCount
    ?? (isMysteryDailyRule(ruleVersion) ? MYSTERY_PUZZLES_DAILY : MYSTERY_PUZZLES_PER_MATCH);
  const count = Math.min(targetCount, unique.length);
  const picked = pickRandom(unique, count);
  const seat = freshSeatProgress(picked);

  const match = await prisma.match.create({
    data: {
      kind: "SOLO",
      status: "PLAYING",
      ruleVersion,
      questionCount: count,
      players: {
        create: { userId: opts.userId, seat: 0, isBot: false },
      },
      mysteryHand: {
        create: {
          puzzleIds: picked.map((p) => p.id),
          currentIndex: 0,
          status: "PLAYING",
          states: seat.states,
          totalScore: 0,
        },
      },
    },
    include: { mysteryHand: true },
  });

  const hand = match.mysteryHand!;
  const puzzle = await loadPuzzle(picked[0]!.id);
  if (!puzzle) {
    throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });
  }

  return {
    matchId: match.id,
    handId: hand.id,
    puzzleCount: count,
    puzzle: buildClientView({
      puzzle,
      state: seat.states[0]!,
      index: 0,
      total: count,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
  };
}

type OwnedContext = {
  match: {
    id: string;
    kind: string;
    status: string;
    ruleVersion: string;
    questionCount: number;
    isPrivate: boolean;
    inviteCode: string | null;
  };
  hand: MysteryHand;
  player: MatchPlayer;
  seat: number;
  duel: boolean;
  progress: MysterySeatProgress;
};

async function getOwnedHand(matchId: string, userId: string): Promise<OwnedContext> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      mysteryHand: true,
      players: { where: { userId } },
    },
  });
  if (!match || !isMysteryRule(match.ruleVersion) || !match.mysteryHand) {
    throw Object.assign(new Error("مسابقه پیدا نشد"), { status: 404 });
  }
  const isSolo = match.kind === "SOLO";
  const isDuel = match.kind === "FRIENDLY_DUEL" || match.kind === "RANKED_DUEL";
  if (!isSolo && !isDuel) {
    throw Object.assign(new Error("مسابقه پیدا نشد"), { status: 404 });
  }
  if (!match.players.length) {
    throw Object.assign(new Error("دسترسی نداری"), { status: 403 });
  }
  const player = match.players[0]!;
  const progress = readSeatProgress(match.mysteryHand, player.seat);
  return {
    match: {
      id: match.id,
      kind: match.kind,
      status: match.status,
      ruleVersion: match.ruleVersion,
      questionCount: match.questionCount,
      isPrivate: match.isPrivate,
      inviteCode: match.inviteCode,
    },
    hand: match.mysteryHand,
    player,
    seat: player.seat,
    duel: isDuel,
    progress,
  };
}

export async function getMysteryState(opts: { matchId: string; userId: string }) {
  const config = await getGameConfig();
  const ctx = await getOwnedHand(opts.matchId, opts.userId);
  const { match, progress, duel, player } = ctx;

  const opponent =
    duel
      ? await prisma.matchPlayer.findFirst({
          where: { matchId: match.id, seat: { not: player.seat } },
          select: {
            seat: true,
            score: true,
            finished: true,
            isBot: true,
            user: { select: { displayName: true, avatarKey: true } },
            botPersona: { select: { displayName: true, avatarKey: true } },
          },
        })
      : null;

  const revealOpp = match.status === "COMPLETED";
  const oppBaseName =
    opponent?.user?.displayName?.trim() ||
    opponent?.botPersona?.displayName?.trim() ||
    "حریف";
  const oppName =
    opponent?.isBot && !opponent.user ? `${oppBaseName} · تمرینی` : oppBaseName;
  const oppAvatar =
    opponent?.user?.avatarKey ?? opponent?.botPersona?.avatarKey ?? null;
  const draw =
    revealOpp && opponent ? progress.totalScore === opponent.score : false;
  const base = {
    matchId: match.id,
    kind: match.kind,
    matchStatus: match.status,
    isPrivate: match.isPrivate,
    inviteCode: match.isPrivate ? match.inviteCode : null,
    duel,
    seat: player.seat,
    seatFinished: player.finished || progress.status === "COMPLETED",
    waitingForOpponent:
      duel && (player.finished || progress.status === "COMPLETED") && match.status === "WAITING",
    status: progress.status,
    totalScore: progress.totalScore,
    currentIndex: progress.currentIndex,
    puzzleCount: ctx.hand.puzzleIds.length,
    finished:
      progress.status === "COMPLETED" &&
      (!duel || match.status === "COMPLETED"),
    opponentScore: revealOpp && opponent ? opponent.score : null,
    opponentName: opponent ? oppName : null,
    draw,
    won:
      revealOpp && opponent
        ? draw
          ? null
          : progress.totalScore > opponent.score
        : null,
    opponent: opponent
      ? {
          seat: opponent.seat,
          finished: opponent.finished,
          displayName: oppName,
          avatarKey: oppAvatar,
          score: revealOpp ? opponent.score : null,
        }
      : null,
  };

  const state = progress.states[progress.currentIndex];
  if (!state || progress.status === "COMPLETED") {
    return { ...base, puzzle: null as ClientMysteryPuzzleView | null };
  }

  const puzzle = await loadPuzzle(state.puzzleId);
  if (!puzzle) {
    throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });
  }

  return {
    ...base,
    puzzle: buildClientView({
      puzzle,
      state,
      index: progress.currentIndex,
      total: ctx.hand.puzzleIds.length,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
  };
}

async function saveProgress(
  ctx: OwnedContext,
  progress: MysterySeatProgress,
) {
  const updated = await persistSeatProgress({
    hand: ctx.hand,
    seat: ctx.seat,
    progress,
    duel: ctx.duel,
  });
  ctx.hand = updated;
  ctx.progress = progress;
  await prisma.matchPlayer.update({
    where: { id: ctx.player.id },
    data: { score: progress.totalScore },
  });
}

export async function requestNextClue(opts: { matchId: string; userId: string }) {
  const config = await getGameConfig();
  const ctx = await getOwnedHand(opts.matchId, opts.userId);
  if (ctx.progress.status !== "PLAYING" || ctx.player.finished) {
    throw Object.assign(new Error("مسابقه تمام شده"), { status: 400 });
  }
  if (ctx.duel && ctx.match.status !== "PLAYING" && ctx.match.status !== "YOUR_TURN") {
    throw Object.assign(new Error("الان نوبت بازی این دوئل نیست"), { status: 400 });
  }

  const progress = { ...ctx.progress, states: [...ctx.progress.states] };
  const state = progress.states[progress.currentIndex];
  if (!state || state.status !== "ACTIVE") {
    throw Object.assign(new Error("معمای فعال نیست"), { status: 400 });
  }
  if (state.cluesRevealed >= MYSTERY_CLUE_COUNT) {
    throw Object.assign(new Error("همه سرنخ‌ها باز شده‌اند"), { status: 400 });
  }

  const nextState = { ...state, cluesRevealed: state.cluesRevealed + 1 };
  progress.states[progress.currentIndex] = nextState;
  await saveProgress(ctx, progress);

  const puzzle = await loadPuzzle(nextState.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  return {
    puzzle: buildClientView({
      puzzle,
      state: nextState,
      index: progress.currentIndex,
      total: ctx.hand.puzzleIds.length,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
  };
}

export async function submitMysteryGuess(opts: {
  matchId: string;
  userId: string;
  footballerId: string;
}) {
  const config = await getGameConfig();
  const ctx = await getOwnedHand(opts.matchId, opts.userId);
  if (ctx.progress.status !== "PLAYING" || ctx.player.finished) {
    throw Object.assign(new Error("مسابقه تمام شده"), { status: 400 });
  }
  if (ctx.duel && ctx.match.status !== "PLAYING" && ctx.match.status !== "YOUR_TURN") {
    throw Object.assign(new Error("الان نوبت بازی این دوئل نیست"), { status: 400 });
  }

  const progress = { ...ctx.progress, states: [...ctx.progress.states] };
  const idx = progress.currentIndex;
  const state = progress.states[idx];
  if (!state || state.status !== "ACTIVE") {
    throw Object.assign(new Error("معمای فعال نیست"), { status: 400 });
  }

  const puzzle = await loadPuzzle(state.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  if (puzzle.footballerId === opts.footballerId) {
    const score = scoreCorrectGuess({
      cluesRevealed: state.cluesRevealed,
      wrongGuesses: state.wrongGuesses,
      wrongPenalty: puzzle.wrongAnswerPenalty || config.mysteryWrongPenalty,
      minimumCorrectScore: puzzle.minimumCorrectScore,
    });
    const nextState: MysteryPuzzleState = {
      ...state,
      status: "SOLVED",
      score,
    };
    progress.states[idx] = nextState;
    progress.totalScore = progress.states.reduce((s, x) => s + x.score, 0);
    await saveProgress(ctx, progress);

    return {
      correct: true as const,
      reveal: revealFromPuzzle(puzzle, nextState),
      totalScore: progress.totalScore,
      puzzleDone: true,
      matchDone: false,
      waitingForOpponent: false,
      nextIndex: idx,
    };
  }

  const wrongGuesses = state.wrongGuesses + 1;
  if (state.cluesRevealed >= MYSTERY_CLUE_COUNT) {
    const nextState: MysteryPuzzleState = {
      ...state,
      wrongGuesses,
      status: "FAILED",
      score: 0,
    };
    progress.states[idx] = nextState;
    progress.totalScore = progress.states.reduce((s, x) => s + x.score, 0);
    await saveProgress(ctx, progress);
    return {
      correct: false as const,
      reveal: revealFromPuzzle(puzzle, nextState),
      totalScore: progress.totalScore,
      puzzleDone: true,
      matchDone: false,
      waitingForOpponent: false,
      nextIndex: idx,
      puzzle: null as ClientMysteryPuzzleView | null,
    };
  }

  const nextState: MysteryPuzzleState = {
    ...state,
    wrongGuesses,
    cluesRevealed: state.cluesRevealed + 1,
  };
  progress.states[idx] = nextState;
  await saveProgress(ctx, progress);

  return {
    correct: false as const,
    reveal: null,
    totalScore: progress.totalScore,
    puzzleDone: false,
    matchDone: false,
    waitingForOpponent: false,
    nextIndex: idx,
    puzzle: buildClientView({
      puzzle,
      state: nextState,
      index: idx,
      total: ctx.hand.puzzleIds.length,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
    message: "پاسخ اشتباه — سرنخ بعدی باز شد",
  };
}

export async function revealMysteryAnswer(opts: { matchId: string; userId: string }) {
  const ctx = await getOwnedHand(opts.matchId, opts.userId);
  if (ctx.progress.status !== "PLAYING" || ctx.player.finished) {
    throw Object.assign(new Error("مسابقه تمام شده"), { status: 400 });
  }
  if (ctx.duel && ctx.match.status !== "PLAYING" && ctx.match.status !== "YOUR_TURN") {
    throw Object.assign(new Error("الان نوبت بازی این دوئل نیست"), { status: 400 });
  }

  const progress = { ...ctx.progress, states: [...ctx.progress.states] };
  const idx = progress.currentIndex;
  const state = progress.states[idx];
  if (!state || state.status !== "ACTIVE") {
    throw Object.assign(new Error("معمای فعال نیست"), { status: 400 });
  }
  const puzzle = await loadPuzzle(state.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  const nextState: MysteryPuzzleState = {
    ...state,
    status: "FAILED",
    score: 0,
  };
  progress.states[idx] = nextState;
  progress.totalScore = progress.states.reduce((s, x) => s + x.score, 0);
  await saveProgress(ctx, progress);

  return {
    reveal: revealFromPuzzle(puzzle, nextState),
    totalScore: progress.totalScore,
    puzzleDone: true,
  };
}

export async function advanceMysteryPuzzle(opts: { matchId: string; userId: string }) {
  const config = await getGameConfig();
  const ctx = await getOwnedHand(opts.matchId, opts.userId);
  const progress = { ...ctx.progress, states: [...ctx.progress.states] };
  const idx = progress.currentIndex;
  const state = progress.states[idx];
  if (!state || state.status === "ACTIVE") {
    throw Object.assign(new Error("اول این معما را تمام کن"), { status: 400 });
  }

  const next = idx + 1;
  if (next >= ctx.hand.puzzleIds.length) {
    return finishMysterySeat({
      ctx,
      progress,
      userId: opts.userId,
    });
  }

  progress.currentIndex = next;
  await saveProgress(ctx, progress);
  const nextState = progress.states[next]!;
  const puzzle = await loadPuzzle(nextState.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  return {
    matchDone: false as const,
    waitingForOpponent: false as const,
    puzzle: buildClientView({
      puzzle,
      state: nextState,
      index: next,
      total: ctx.hand.puzzleIds.length,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
    totalScore: progress.totalScore,
  };
}

async function finishMysterySeat(opts: {
  ctx: OwnedContext;
  progress: MysterySeatProgress;
  userId: string;
}) {
  const { ctx } = opts;
  const progress: MysterySeatProgress = {
    ...opts.progress,
    status: "COMPLETED",
    totalScore: opts.progress.states.reduce((s, x) => s + x.score, 0),
  };
  const solvedCount = progress.states.filter((s) => s.status === "SOLVED").length;

  if (!ctx.duel) {
    return finishMysterySolo({
      matchId: ctx.match.id,
      userId: opts.userId,
      hand: ctx.hand,
      progress,
      playerId: ctx.player.id,
      solvedCount,
      ruleVersion: ctx.match.ruleVersion,
    });
  }

  return finishMysteryDuelSeat({
    ctx,
    progress,
    userId: opts.userId,
    solvedCount,
  });
}

/** Close a still-playing solo mystery run so a daily attempt cannot be restarted. */
export async function finishOpenMysterySolo(opts: { matchId: string; userId: string }) {
  let ctx: OwnedContext;
  try {
    ctx = await getOwnedHand(opts.matchId, opts.userId);
  } catch {
    return null;
  }
  if (ctx.duel || ctx.match.status !== "PLAYING") return null;

  const progress: MysterySeatProgress = {
    ...ctx.progress,
    status: "COMPLETED",
    totalScore: ctx.progress.states.reduce((sum, state) => sum + state.score, 0),
  };
  const solvedCount = progress.states.filter((state) => state.status === "SOLVED").length;
  return finishMysterySolo({
    matchId: ctx.match.id,
    userId: opts.userId,
    hand: ctx.hand,
    progress,
    playerId: ctx.player.id,
    solvedCount,
    ruleVersion: ctx.match.ruleVersion,
  });
}

async function finishMysterySolo(opts: {
  matchId: string;
  userId: string;
  hand: MysteryHand;
  progress: MysterySeatProgress;
  playerId: string;
  solvedCount: number;
  ruleVersion: string;
}) {
  const totalScore = opts.progress.totalScore;
  const isDaily = isMysteryDailyRule(opts.ruleVersion);
  const already = await prisma.match.findUnique({ where: { id: opts.matchId } });
  if (already?.status === "COMPLETED") {
    return {
      matchDone: true as const,
      waitingForOpponent: false as const,
      totalScore,
      solvedCount: opts.solvedCount,
      rewards: null as { xp: number; coin: number; money: number; fan: number } | null,
      record: null as { updated: boolean; soloBestScore?: number } | null,
      opponentScore: null as number | null,
      opponentName: null as string | null,
      draw: false as boolean,
      won: null as boolean | null,
    };
  }

  const rewardUnits = Math.max(opts.solvedCount, Math.round(totalScore / 100));
  const rewards = isDaily
    ? await (await import("@/lib/daily")).dailyRewardBundle(opts.solvedCount)
    : soloRewards(rewardUnits, await loadBalanceConfig());

  await prisma.$transaction(
    async (tx) => {
      await tx.mysteryHand.update({
        where: { id: opts.hand.id },
        data: {
          status: "COMPLETED",
          totalScore,
          currentIndex: opts.progress.currentIndex,
          states: opts.progress.states,
        },
      });
      await tx.match.updateMany({
        where: { id: opts.matchId, status: "PLAYING" },
        data: { status: "COMPLETED" },
      });
      await tx.matchPlayer.update({
        where: { id: opts.playerId },
        data: { score: totalScore, finished: true },
      });
      await storeSeatRewards(tx, opts.playerId, rewards);
      await tx.user.update({
        where: { id: opts.userId },
        data: {
          xp: { increment: rewards.xp },
          coin: { increment: rewards.coin },
          money: { increment: rewards.money },
        },
      });
    },
    { timeout: 20_000 },
  );

  if (isDaily) {
    const { completeDailyAttempt } = await import("@/lib/daily");
    await completeDailyAttempt({
      userId: opts.userId,
      matchId: opts.matchId,
      score: totalScore,
      correctCount: opts.solvedCount,
    });
  }

  await syncUserLevel(opts.userId);
  const record = null;
  const missionsTouched = await bumpMissions(opts.userId, {
    classicMatch: 0,
    contentModeMatch: isDaily ? 0 : 1,
    mysteryMatch: isDaily ? 0 : 1,
    dailyChallenge: isDaily ? 1 : 0,
    soloScore: isDaily ? undefined : totalScore,
    correctAnswers: opts.solvedCount,
  });

  return {
    matchDone: true as const,
    waitingForOpponent: false as const,
    totalScore,
    solvedCount: opts.solvedCount,
    rewards,
    record,
    missionsTouched,
    opponentScore: null as number | null,
    opponentName: null as string | null,
    draw: false as boolean,
    won: null as boolean | null,
  };
}

async function finishMysteryDuelSeat(opts: {
  ctx: OwnedContext;
  progress: MysterySeatProgress;
  userId: string;
  solvedCount: number;
}) {
  const { ctx, progress, userId, solvedCount } = opts;
  const totalScore = progress.totalScore;

  await persistSeatProgress({
    hand: ctx.hand,
    seat: ctx.seat,
    progress,
    duel: true,
  });
  await prisma.matchPlayer.update({
    where: { id: ctx.player.id },
    data: { score: totalScore, finished: true },
  });

  const refreshed = await prisma.matchPlayer.findMany({
    where: { matchId: ctx.match.id },
  });
  const allFinished = refreshed.length >= 2 && refreshed.every((p) => p.finished);

  if (!allFinished) {
    const toWaiting = nextStatus(
      ctx.match.status === "YOUR_TURN" ? "YOUR_TURN" : "PLAYING",
      { type: "WAIT_OPPONENT" },
    );
    await prisma.match.updateMany({
      where: { id: ctx.match.id, status: { in: ["PLAYING", "YOUR_TURN"] } },
      data: { status: toWaiting },
    });
    return {
      matchDone: false as const,
      waitingForOpponent: true as const,
      totalScore,
      solvedCount,
      rewards: null as { xp: number; coin: number; money: number; fan: number } | null,
      record: null,
      opponentScore: null as number | null,
      won: null as boolean | null,
    };
  }

  return settleMysteryDuel({
    matchId: ctx.match.id,
    handId: ctx.hand.id,
    actorUserId: userId,
    ranked: ctx.match.kind === "RANKED_DUEL",
  });
}

export async function settleMysteryDuel(opts: {
  matchId: string;
  handId: string;
  actorUserId: string;
  ranked: boolean;
}) {
  const players = await prisma.matchPlayer.findMany({
    where: { matchId: opts.matchId },
    orderBy: { seat: "asc" },
  });
  const balance = await loadBalanceConfig();

  const already = await prisma.match.findUnique({
    where: { id: opts.matchId },
    select: { status: true, kind: true, isPrivate: true },
  });
  if (already?.status === "COMPLETED") {
    const me = players.find((p) => p.userId === opts.actorUserId);
    const opp = players.find((p) => p.id !== me?.id);
    const draw = Boolean(me && opp && me.score === opp.score);
    const opponentName = await resolveMysteryOpponentName(opp?.id ?? null);
    return {
      matchDone: true as const,
      waitingForOpponent: false as const,
      totalScore: me?.score ?? 0,
      solvedCount: 0,
      rewards: null as { xp: number; coin: number; money: number; fan: number } | null,
      record: null,
      opponentScore: opp?.score ?? null,
      opponentName,
      draw,
      won: me && opp ? (draw ? null : me.score > opp.score) : null,
    };
  }

  type Paid = {
    playerId: string;
    userId: string | null;
    score: number;
    solvedUnits: number;
    rewards: { xp: number; coin: number; money: number; fan: number };
  };

  const kind = opts.ranked ? ("RANKED_DUEL" as const) : ("FRIENDLY_DUEL" as const);
  const isPrivate = already?.isPrivate === true;
  let paid: Paid[] = [];

  await prisma.$transaction(
    async (tx) => {
      await tx.mysteryHand.update({
        where: { id: opts.handId },
        data: { status: "COMPLETED" },
      });
      const done = await tx.match.updateMany({
        where: { id: opts.matchId, status: { in: ["PLAYING", "WAITING", "YOUR_TURN"] } },
        data: { status: "COMPLETED" },
      });
      if (done.count === 0) {
        throw Object.assign(new Error("وضعیت دوئل عوض شد"), { status: 409 });
      }

      const nextPaid: Paid[] = [];
      for (const p of players) {
        const units = Math.max(1, Math.round(p.score / 100));
        if (!p.userId) {
          nextPaid.push({
            playerId: p.id,
            userId: null,
            score: p.score,
            solvedUnits: units,
            rewards: { xp: 0, coin: 0, money: 0, fan: 0 },
          });
          continue;
        }
        const flags = await resolveDuelEconomyFlags({
          userId: p.userId,
          kind,
          isPrivate,
          cfg: balance,
          db: tx,
        });
        const rewards = duelSeatRewards(units, balance, flags);
        nextPaid.push({
          playerId: p.id,
          userId: p.userId,
          score: p.score,
          solvedUnits: units,
          rewards,
        });
        await tx.user.update({
          where: { id: p.userId },
          data: {
            xp: { increment: rewards.xp },
            coin: { increment: rewards.coin },
            money: { increment: rewards.money },
          },
        });
        await storeSeatRewards(tx, p.id, rewards);
      }
      paid = nextPaid;
    },
    { timeout: 20_000 },
  );

  const { recordProductEvent } = await import("@/lib/product-events");
  await recordProductEvent({
    name: "duel_complete",
    userId: opts.actorUserId,
    matchId: opts.matchId,
    props: { source: "mystery", kind: opts.ranked ? "RANKED_DUEL" : "FRIENDLY_DUEL" },
  });

  for (const row of paid) {
    if (!row.userId) continue;
    await syncUserLevel(row.userId);
    const iWon =
      opts.ranked &&
      paid.length >= 2 &&
      row.score > (paid.find((p) => p.playerId !== row.playerId)?.score ?? -1);
    await bumpMissions(row.userId, {
      classicMatch: 0,
      contentModeMatch: 1,
      mysteryMatch: 1,
      rankedMatch: opts.ranked ? 1 : 0,
      rankedWin: opts.ranked && iWon ? 1 : 0,
      correctAnswers: row.solvedUnits,
    });
  }

  if (opts.ranked) {
    await applyMysteryRankedElo(opts.matchId, players);
  }

  const me = paid.find((p) => p.userId === opts.actorUserId);
  const oppPaid = paid.find((p) => p.playerId !== me?.playerId);
  const oppRow = players.find((p) => p.id === oppPaid?.playerId);
  const oppLabel = await resolveMysteryOpponentName(oppRow?.id ?? null);
  const draw = Boolean(me && oppPaid && me.score === oppPaid.score);
  return {
    matchDone: true as const,
    waitingForOpponent: false as const,
    totalScore: me?.score ?? 0,
    solvedCount: me?.solvedUnits ?? 0,
    rewards: me?.rewards ?? null,
    record: null,
    opponentScore: oppPaid?.score ?? null,
    opponentName: oppLabel,
    draw,
    won: me && oppPaid ? (draw ? null : me.score > oppPaid.score) : null,
  };
}

async function resolveMysteryOpponentName(playerId: string | null) {
  if (!playerId) return null;
  const row = await prisma.matchPlayer.findUnique({
    where: { id: playerId },
    select: {
      user: { select: { displayName: true } },
      botPersona: { select: { displayName: true } },
    },
  });
  const name =
    row?.user?.displayName?.trim() ||
    row?.botPersona?.displayName?.trim() ||
    "حریف";
  return row?.botPersona && !row.user ? `${name} · تمرینی` : name;
}

async function countCompletedMysteryRanked(userId: string) {
  return prisma.matchPlayer.count({
    where: {
      userId,
      isBot: false,
      finished: true,
      match: { kind: "RANKED_DUEL", ruleVersion: "mystery", status: "COMPLETED" },
    },
  });
}

async function applyMysteryRankedElo(
  matchId: string,
  players: { id: string; userId: string | null; score: number; isBot: boolean }[],
) {
  const humans = players.filter((p) => p.userId && !p.isBot);
  if (humans.length < 2) return;
  const a = humans[0]!;
  const b = humans[1]!;
  const { applyEloPair } = await import("@/lib/elo");
  const {
    pairEloK,
    loadBalanceConfig: loadBal,
    rankedFanForOutcome,
  } = await import("@/lib/balance");
  const balance = await loadBal();
  const users = await prisma.user.findMany({
    where: { id: { in: [a.userId!, b.userId!] } },
    select: { id: true, ratingClassic: true },
  });
  const ratingA = users.find((u) => u.id === a.userId)?.ratingClassic ?? 1000;
  const ratingB = users.find((u) => u.id === b.userId)?.ratingClassic ?? 1000;
  const gamesA = await countCompletedMysteryRanked(a.userId!);
  const gamesB = await countCompletedMysteryRanked(b.userId!);
  const k = pairEloK(Math.max(0, gamesA - 1), Math.max(0, gamesB - 1), balance);
  const pair = applyEloPair({
    ratingA,
    ratingB,
    scoreA: a.score,
    scoreB: b.score,
    k,
  });
  await prisma.$transaction(async (tx) => {
    await tx.matchPlayer.update({
      where: { id: a.id },
      data: {
        ratingBefore: ratingA,
        ratingDelta: pair.deltaA,
        rewardFan: rankedFanForOutcome(pair.outcomeA, balance),
      },
    });
    await tx.matchPlayer.update({
      where: { id: b.id },
      data: {
        ratingBefore: ratingB,
        ratingDelta: pair.deltaB,
        rewardFan: rankedFanForOutcome((1 - pair.outcomeA) as 0 | 0.5 | 1, balance),
      },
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
  });
  void matchId;
}

/** Offline bot seat simulation for mystery duel. */
export function simulateMysteryBotProgress(
  puzzles: { id: string; version: number }[],
  accuracyPct: number,
  wrongPenalty = 5,
): MysterySeatProgress {
  const progress = freshSeatProgress(puzzles);
  const clampAcc = Math.min(95, Math.max(25, accuracyPct));

  for (let i = 0; i < progress.states.length; i++) {
    const state = progress.states[i]!;
    const hit = Math.random() * 100 < clampAcc;
    if (hit) {
      // Stronger bots open fewer clues
      const clueBias = clampAcc >= 80 ? 1 : clampAcc >= 65 ? 2 : 3;
      const cluesRevealed = Math.min(
        MYSTERY_CLUE_COUNT,
        Math.max(1, clueBias + (Math.random() < 0.35 ? 1 : 0)),
      );
      const wrongGuesses = Math.random() < 0.25 ? 1 : 0;
      state.cluesRevealed = cluesRevealed;
      state.wrongGuesses = wrongGuesses;
      state.status = "SOLVED";
      state.score = scoreCorrectGuess({
        cluesRevealed,
        wrongGuesses,
        wrongPenalty,
        minimumCorrectScore: 5,
      });
    } else {
      state.cluesRevealed = MYSTERY_CLUE_COUNT;
      state.wrongGuesses = 2;
      state.status = "FAILED";
      state.score = 0;
    }
    progress.states[i] = state;
  }

  progress.currentIndex = progress.states.length - 1;
  progress.totalScore = progress.states.reduce((s, x) => s + x.score, 0);
  progress.status = "COMPLETED";
  return progress;
}

export { freshSeatProgress, pickRandom };
