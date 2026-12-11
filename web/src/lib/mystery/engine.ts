import type { MysteryHand, MysteryPuzzle, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getGameConfig } from "@/lib/game-config";
import { loadBalanceConfig, soloRewards } from "@/lib/balance";
import { bumpMissions, syncUserLevel, updateSoloBestScore } from "@/lib/missions";
import { parseClues, clueTypeLabel } from "./clues";
import { mysteryTables } from "./db";
import { potentialScoreNow, scoreCorrectGuess } from "./scoring";
import {
  MYSTERY_CATEGORIES,
  MYSTERY_CLUE_COUNT,
  MYSTERY_PUZZLES_PER_MATCH,
  MYSTERY_RULE,
  type ClientMysteryPuzzleView,
  type MysteryPuzzleState,
  type MysteryRevealPayload,
} from "./types";

function categoryTitle(slug: string): string {
  return MYSTERY_CATEGORIES.find((c) => c.slug === slug)?.titleFa ?? slug;
}

function asStates(raw: unknown): MysteryPuzzleState[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is MysteryPuzzleState => {
    if (!s || typeof s !== "object") return false;
    const o = s as MysteryPuzzleState;
    return (
      typeof o.puzzleId === "string" &&
      typeof o.version === "number" &&
      typeof o.cluesRevealed === "number" &&
      typeof o.wrongGuesses === "number" &&
      (o.status === "ACTIVE" || o.status === "SOLVED" || o.status === "FAILED") &&
      typeof o.score === "number"
    );
  });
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
    throw Object.assign(new Error("مود «من کی هستم؟» الان خاموش است"), { status: 403 });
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

export async function startMysterySolo(opts: {
  userId: string;
  categorySlug?: string;
  difficulty?: string;
}): Promise<{
  matchId: string;
  handId: string;
  puzzleCount: number;
  puzzle: ClientMysteryPuzzleView;
}> {
  const config = await assertMysterySoloEnabled();
  const where: Prisma.MysteryPuzzleWhereInput = {
    isPublished: true,
    status: "PUBLISHED",
    locale: "fa",
    footballer: { isActive: true },
  };
  if (opts.categorySlug?.trim()) {
    where.categorySlug = opts.categorySlug.trim();
  }
  if (
    opts.difficulty &&
    ["EASY", "MEDIUM", "HARD", "EXPERT", "LEGENDARY"].includes(opts.difficulty)
  ) {
    where.difficulty = opts.difficulty as Prisma.EnumQuestionDifficultyFilter["equals"];
  }

  const { mysteryPuzzle } = mysteryTables();
  const pool = await mysteryPuzzle.findMany({
    where,
    select: { id: true, footballerId: true, version: true },
    take: 80,
  });

  // Unique footballers only
  const seenPlayers = new Set<string>();
  const unique: typeof pool = [];
  for (const p of pool) {
    if (seenPlayers.has(p.footballerId)) continue;
    seenPlayers.add(p.footballerId);
    unique.push(p);
  }

  if (unique.length < 1) {
    throw Object.assign(new Error("معمای منتشرشده‌ای برای این فیلتر نیست"), { status: 400 });
  }

  const count = Math.min(MYSTERY_PUZZLES_PER_MATCH, unique.length);
  const picked = pickRandom(unique, count);
  const states: MysteryPuzzleState[] = picked.map((p) => ({
    puzzleId: p.id,
    version: p.version,
    cluesRevealed: 1,
    wrongGuesses: 0,
    status: "ACTIVE",
    score: 0,
  }));

  const match = await prisma.match.create({
    data: {
      kind: "SOLO",
      status: "PLAYING",
      ruleVersion: MYSTERY_RULE,
      questionCount: count,
      players: {
        create: { userId: opts.userId, seat: 0, isBot: false },
      },
      mysteryHand: {
        create: {
          puzzleIds: picked.map((p) => p.id),
          currentIndex: 0,
          status: "PLAYING",
          states,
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

  const wrongPenalty = config.mysteryWrongPenalty;
  return {
    matchId: match.id,
    handId: hand.id,
    puzzleCount: count,
    puzzle: buildClientView({
      puzzle,
      state: states[0]!,
      index: 0,
      total: count,
      wrongPenalty,
    }),
  };
}

async function getOwnedHand(matchId: string, userId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      mysteryHand: true,
      players: { where: { userId, seat: 0 } },
    },
  });
  if (!match || match.kind !== "SOLO" || !match.ruleVersion.startsWith("mystery")) {
    throw Object.assign(new Error("مسابقه پیدا نشد"), { status: 404 });
  }
  if (!match.players.length) {
    throw Object.assign(new Error("دسترسی نداری"), { status: 403 });
  }
  if (!match.mysteryHand) {
    throw Object.assign(new Error("دست معما نیست"), { status: 404 });
  }
  return { match, hand: match.mysteryHand, player: match.players[0]! };
}

export async function getMysteryState(opts: { matchId: string; userId: string }) {
  const config = await getGameConfig();
  const { match, hand } = await getOwnedHand(opts.matchId, opts.userId);
  const states = asStates(hand.states);
  const idx = hand.currentIndex;
  const state = states[idx];
  if (!state) {
    return {
      matchId: match.id,
      status: hand.status,
      totalScore: hand.totalScore,
      currentIndex: idx,
      puzzleCount: hand.puzzleIds.length,
      puzzle: null as ClientMysteryPuzzleView | null,
      finished: hand.status === "COMPLETED",
    };
  }
  const puzzle = await loadPuzzle(state.puzzleId);
  if (!puzzle) {
    throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });
  }
  return {
    matchId: match.id,
    status: hand.status,
    totalScore: hand.totalScore,
    currentIndex: idx,
    puzzleCount: hand.puzzleIds.length,
    puzzle: buildClientView({
      puzzle,
      state,
      index: idx,
      total: hand.puzzleIds.length,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
    finished: hand.status === "COMPLETED",
  };
}

async function persistHand(
  hand: MysteryHand,
  states: MysteryPuzzleState[],
  patch: Partial<{ currentIndex: number; status: string; totalScore: number }>,
) {
  const { mysteryHand } = mysteryTables();
  if (!mysteryHand || typeof mysteryHand.update !== "function") {
    throw Object.assign(
      new Error("کلاینت دیتابیس قدیمی است — سرور را ری‌استارت کن"),
      { status: 503 },
    );
  }
  return mysteryHand.update({
    where: { id: hand.id },
    data: {
      states,
      ...(patch.currentIndex !== undefined ? { currentIndex: patch.currentIndex } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.totalScore !== undefined ? { totalScore: patch.totalScore } : {}),
    },
  });
}

export async function requestNextClue(opts: { matchId: string; userId: string }) {
  const config = await getGameConfig();
  const { hand } = await getOwnedHand(opts.matchId, opts.userId);
  if (hand.status !== "PLAYING") {
    throw Object.assign(new Error("مسابقه تمام شده"), { status: 400 });
  }
  const states = asStates(hand.states);
  const state = states[hand.currentIndex];
  if (!state || state.status !== "ACTIVE") {
    throw Object.assign(new Error("معمای فعال نیست"), { status: 400 });
  }
  if (state.cluesRevealed >= MYSTERY_CLUE_COUNT) {
    throw Object.assign(new Error("همه سرنخ‌ها باز شده‌اند"), { status: 400 });
  }

  state.cluesRevealed += 1;
  states[hand.currentIndex] = state;
  await persistHand(hand, states, {});

  const puzzle = await loadPuzzle(state.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  return {
    puzzle: buildClientView({
      puzzle,
      state,
      index: hand.currentIndex,
      total: hand.puzzleIds.length,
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
  const { hand, player } = await getOwnedHand(opts.matchId, opts.userId);
  if (hand.status !== "PLAYING") {
    throw Object.assign(new Error("مسابقه تمام شده"), { status: 400 });
  }
  const states = asStates(hand.states);
  const idx = hand.currentIndex;
  const state = states[idx];
  if (!state || state.status !== "ACTIVE") {
    throw Object.assign(new Error("معمای فعال نیست"), { status: 400 });
  }

  const puzzle = await loadPuzzle(state.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  const correct = puzzle.footballerId === opts.footballerId;
  if (correct) {
    const score = scoreCorrectGuess({
      cluesRevealed: state.cluesRevealed,
      wrongGuesses: state.wrongGuesses,
      wrongPenalty: puzzle.wrongAnswerPenalty || config.mysteryWrongPenalty,
      minimumCorrectScore: puzzle.minimumCorrectScore,
    });
    state.status = "SOLVED";
    state.score = score;
    states[idx] = state;
    const totalScore = states.reduce((s, x) => s + x.score, 0);
    await persistHand(hand, states, { totalScore });
    await prisma.matchPlayer.update({
      where: { id: player.id },
      data: { score: totalScore },
    });

    return {
      correct: true as const,
      reveal: revealFromPuzzle(puzzle, state),
      totalScore,
      puzzleDone: true,
      matchDone: false,
      nextIndex: idx,
    };
  }

  // Wrong guess: penalty + auto open next clue (or fail on last)
  state.wrongGuesses += 1;
  if (state.cluesRevealed >= MYSTERY_CLUE_COUNT) {
    state.status = "FAILED";
    state.score = 0;
    states[idx] = state;
    const totalScore = states.reduce((s, x) => s + x.score, 0);
    await persistHand(hand, states, { totalScore });
    await prisma.matchPlayer.update({
      where: { id: player.id },
      data: { score: totalScore },
    });
    return {
      correct: false as const,
      reveal: revealFromPuzzle(puzzle, state),
      totalScore,
      puzzleDone: true,
      matchDone: false,
      nextIndex: idx,
      puzzle: null as ClientMysteryPuzzleView | null,
    };
  }

  state.cluesRevealed += 1;
  states[idx] = state;
  await persistHand(hand, states, {});

  return {
    correct: false as const,
    reveal: null,
    totalScore: hand.totalScore,
    puzzleDone: false,
    matchDone: false,
    nextIndex: idx,
    puzzle: buildClientView({
      puzzle,
      state,
      index: idx,
      total: hand.puzzleIds.length,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
    message: "پاسخ اشتباه — سرنخ بعدی باز شد",
  };
}

export async function revealMysteryAnswer(opts: { matchId: string; userId: string }) {
  const { hand, player } = await getOwnedHand(opts.matchId, opts.userId);
  if (hand.status !== "PLAYING") {
    throw Object.assign(new Error("مسابقه تمام شده"), { status: 400 });
  }
  const states = asStates(hand.states);
  const idx = hand.currentIndex;
  const state = states[idx];
  if (!state || state.status !== "ACTIVE") {
    throw Object.assign(new Error("معمای فعال نیست"), { status: 400 });
  }
  const puzzle = await loadPuzzle(state.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  state.status = "FAILED";
  state.score = 0;
  states[idx] = state;
  const totalScore = states.reduce((s, x) => s + x.score, 0);
  await persistHand(hand, states, { totalScore });
  await prisma.matchPlayer.update({
    where: { id: player.id },
    data: { score: totalScore },
  });

  return {
    reveal: revealFromPuzzle(puzzle, state),
    totalScore,
    puzzleDone: true,
  };
}

export async function advanceMysteryPuzzle(opts: { matchId: string; userId: string }) {
  const config = await getGameConfig();
  const { match, hand, player } = await getOwnedHand(opts.matchId, opts.userId);
  const states = asStates(hand.states);
  const idx = hand.currentIndex;
  const state = states[idx];
  if (!state || state.status === "ACTIVE") {
    throw Object.assign(new Error("اول این معما را تمام کن"), { status: 400 });
  }

  const next = idx + 1;
  if (next >= hand.puzzleIds.length) {
    return finishMysteryMatch({ matchId: match.id, userId: opts.userId, hand, states, playerId: player.id });
  }

  await persistHand(hand, states, { currentIndex: next });
  const nextState = states[next]!;
  const puzzle = await loadPuzzle(nextState.puzzleId);
  if (!puzzle) throw Object.assign(new Error("معما پیدا نشد"), { status: 500 });

  return {
    matchDone: false as const,
    puzzle: buildClientView({
      puzzle,
      state: nextState,
      index: next,
      total: hand.puzzleIds.length,
      wrongPenalty: config.mysteryWrongPenalty,
    }),
    totalScore: hand.totalScore,
  };
}

async function finishMysteryMatch(opts: {
  matchId: string;
  userId: string;
  hand: MysteryHand;
  states: MysteryPuzzleState[];
  playerId: string;
}) {
  const totalScore = opts.states.reduce((s, x) => s + x.score, 0);
  const solvedCount = opts.states.filter((s) => s.status === "SOLVED").length;

  const already = await prisma.match.findUnique({ where: { id: opts.matchId } });
  if (already?.status === "COMPLETED") {
    return {
      matchDone: true as const,
      totalScore,
      solvedCount,
      rewards: null as { xp: number; coin: number; money: number; fan: number } | null,
      record: null as { updated: boolean; soloBestScore?: number } | null,
    };
  }

  // Reward: treat each 100 mystery points ≈ 1 classic correct for economy feel,
  // but at least solvedCount so completing puzzles always pays something.
  const rewardUnits = Math.max(solvedCount, Math.round(totalScore / 100));
  const rewards = soloRewards(rewardUnits, await loadBalanceConfig());

  await prisma.$transaction(async (tx) => {
    await tx.mysteryHand.update({
      where: { id: opts.hand.id },
      data: { status: "COMPLETED", totalScore, states: opts.states },
    });
    await tx.match.updateMany({
      where: { id: opts.matchId, status: "PLAYING" },
      data: { status: "COMPLETED" },
    });
    await tx.matchPlayer.update({
      where: { id: opts.playerId },
      data: { score: totalScore, finished: true },
    });
    await tx.user.update({
      where: { id: opts.userId },
      data: {
        xp: { increment: rewards.xp },
        coin: { increment: rewards.coin },
        money: { increment: rewards.money },
      },
    });
  });

  await syncUserLevel(opts.userId);
  const record = await updateSoloBestScore(opts.userId, totalScore);
  const missionsTouched = await bumpMissions(opts.userId, {
    classicMatch: 1,
    contentModeMatch: 1,
    soloScore: totalScore,
    correctAnswers: solvedCount,
  });

  return {
    matchDone: true as const,
    totalScore,
    solvedCount,
    rewards,
    record,
    missionsTouched,
  };
}
