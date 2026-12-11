import { prisma } from "@/lib/db";
import { loadBalanceConfig, soloRewards, type RewardBundle } from "@/lib/balance";
import { completeDailyAttempt, dailyRewardBundle } from "@/lib/daily";
import {
  bumpMissions,
  syncUserLevel,
  updateHigherBestStreak,
  updateSoloBestScore,
} from "@/lib/missions";
import { isHigherSuddenRule } from "@/lib/modes";
import { ensureWeeklyCupWeek, isWeeklyCupRule } from "@/lib/weekly-cup";
import { isPracticeRule, isVisionRule } from "@/lib/vision";

export type SoloFinishResult = {
  alreadyDone: boolean;
  score: number;
  correctCount: number;
  rewards: RewardBundle | null;
  record: {
    updated: boolean;
    soloBestScore?: number;
    higherBestStreak?: number;
  } | null;
  missionsTouched: string[];
};

/**
 * Complete a PLAYING Solo match early or at natural end.
 * Idempotent if already COMPLETED.
 */
export async function finishSoloMatch(opts: {
  userId: string;
  matchId: string;
}): Promise<SoloFinishResult> {
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: { where: { userId: opts.userId, seat: 0 } },
    },
  });

  if (!match || match.kind !== "SOLO" || match.players.length === 0) {
    throw Object.assign(new Error("مچ پیدا نشد"), { status: 404 });
  }

  const player = match.players[0]!;
  const correctCount = await prisma.matchTurn.count({
    where: { matchId: opts.matchId, seat: 0, isCorrect: true },
  });

  if (match.status === "COMPLETED") {
    return {
      alreadyDone: true,
      score: player.score,
      correctCount,
      rewards: null,
      record: null,
      missionsTouched: [],
    };
  }

  if (match.status !== "PLAYING") {
    throw Object.assign(new Error("مچ قابل اتمام نیست"), { status: 400 });
  }

  const rule = match.ruleVersion || "classic-v1";
  const isDaily = rule.startsWith("daily");
  const isPractice = isPracticeRule(rule);
  const zeroRewards: RewardBundle = { xp: 0, coin: 0, money: 0, fan: 0 };
  const rewards = isPractice
    ? zeroRewards
    : isDaily
      ? await dailyRewardBundle(correctCount)
      : soloRewards(correctCount, await loadBalanceConfig());

  await prisma.$transaction(async (tx) => {
    const marked = await tx.match.updateMany({
      where: { id: match.id, status: "PLAYING" },
      data: { status: "COMPLETED" },
    });
    if (marked.count === 0) return;

    await tx.matchPlayer.update({
      where: { id: player.id },
      data: { finished: true },
    });
    if (!isPractice) {
      await tx.user.update({
        where: { id: opts.userId },
        data: {
          xp: { increment: rewards.xp },
          coin: { increment: rewards.coin },
          money: { increment: rewards.money },
          ...(rewards.fan > 0 ? { fan: { increment: rewards.fan } } : {}),
        },
      });
    }
  });

  // Re-read in case race completed elsewhere without rewards path.
  const fresh = await prisma.match.findUnique({ where: { id: match.id } });
  if (fresh?.status !== "COMPLETED") {
    throw Object.assign(new Error("اتمام مچ ناموفق"), { status: 500 });
  }

  if (isPractice) {
    return {
      alreadyDone: false,
      score: player.score,
      correctCount,
      rewards: zeroRewards,
      record: null,
      missionsTouched: [],
    };
  }

  let record: SoloFinishResult["record"] = null;
  const isClassic = rule.startsWith("classic") || rule.includes("classic");
  const isCareer = rule.includes("career");
  const isHigher = rule.includes("higher");
  const isMissing = rule.includes("missing");
  const isKit = rule.includes("kit") && !rule.includes("logo");
  const isLogo = rule.includes("logo");
  const isSilhouette = rule.includes("silhouette");
  const isStadium = rule.includes("stadium");
  const isSpeed = rule.startsWith("speed");
  const isSurvival = rule.startsWith("survival");
  const isStreak = rule.startsWith("streak");
  const isMarathon = rule.startsWith("marathon");
  const isPenalty = rule.startsWith("penalty");
  const isVision = isVisionRule(rule);

  if (isDaily) {
    await completeDailyAttempt({
      userId: opts.userId,
      matchId: opts.matchId,
      score: player.score,
      correctCount,
    });
  }

  const isCup = isWeeklyCupRule(rule);

  if ((isClassic && !isDaily) || isCup) {
    record = await updateSoloBestScore(opts.userId, player.score);
  } else if (isHigherSuddenRule(rule)) {
    record = await updateHigherBestStreak(opts.userId, correctCount);
  }

  let cupSlugEvents: Record<string, number> | undefined;
  if (isCup && correctCount > 0) {
    const week = await ensureWeeklyCupWeek();
    cupSlugEvents = { [week.categorySlug]: correctCount };
    const category = await prisma.category.findUnique({
      where: { slug: week.categorySlug },
      select: { id: true },
    });
    if (category) {
      await prisma.playerCategoryStat.upsert({
        where: {
          userId_categoryId: { userId: opts.userId, categoryId: category.id },
        },
        create: {
          userId: opts.userId,
          categoryId: category.id,
          attemptCount: match.questionCount,
          correctCount,
        },
        update: {
          attemptCount: { increment: match.questionCount },
          correctCount: { increment: correctCount },
        },
      });
    }
  }

  const bumped = await bumpMissions(opts.userId, {
    classicMatch: (isClassic && !isDaily) || isCup ? 1 : 0,
    careerMatch: isCareer && !isDaily ? 1 : 0,
    higherMatch: isHigher && !isDaily ? 1 : 0,
    missingMatch: isMissing && !isDaily ? 1 : 0,
    kitMatch: isKit && !isDaily ? 1 : 0,
    logoMatch: isLogo && !isDaily ? 1 : 0,
    silhouetteMatch: isSilhouette && !isDaily ? 1 : 0,
    stadiumMatch: isStadium && !isDaily ? 1 : 0,
    speedMatch: isSpeed && !isDaily ? 1 : 0,
    survivalMatch: isSurvival && !isDaily ? 1 : 0,
    streakMatch: isStreak && !isDaily ? 1 : 0,
    marathonMatch: isMarathon && !isDaily ? 1 : 0,
    penaltyMatch: isPenalty && !isDaily ? 1 : 0,
    contentModeMatch:
      (isCareer ||
        isHigher ||
        isMissing ||
        isKit ||
        isLogo ||
        isSilhouette ||
        isStadium) &&
      !isDaily
        ? 1
        : 0,
    visionMatch: isVision && !isDaily ? 1 : 0,
    dailyChallenge: isDaily ? 1 : 0,
    correctAnswers: correctCount,
    soloScore: (isClassic && !isDaily) || isCup ? player.score : undefined,
    categoryCorrect: isCup ? correctCount : undefined,
    categoryCorrectBySlug: cupSlugEvents,
  });

  await syncUserLevel(opts.userId);

  return {
    alreadyDone: false,
    score: player.score,
    correctCount,
    rewards,
    record,
    missionsTouched: bumped.touched,
  };
}
