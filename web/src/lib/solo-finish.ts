import { prisma } from "@/lib/db";
import {
  loadBalanceConfig,
  soloRewards,
  visionRewards,
  type RewardBundle,
} from "@/lib/balance";
import {
  clubPathOutcomeSnapshot,
  creditClubPathRun,
  isClubRule,
  parseClubKhan,
  type ClubPathRunOutcome,
} from "@/lib/club-path";
import { completeDailyAttempt, dailyRewardBundle } from "@/lib/daily";
import {
  bumpMissions,
  syncUserLevel,
  updateHigherBestStreak,
  updateSoloBestScore,
} from "@/lib/missions";
import { isHigherSuddenRule } from "@/lib/modes";
import { getGameConfig } from "@/lib/game-config";
import { ensureWeeklyCupWeek, isWeeklyCupRule } from "@/lib/weekly-cup";
import { isPracticeRule, isVisionRule } from "@/lib/vision";
import { storeSeatRewards } from "@/lib/match-rewards";
import { TtlCache } from "@/lib/ttl-cache";

/** Granted solo rewards by matchId — Result page may hit alreadyDone after /answer. */
const grantedSoloRewards = new TtlCache<RewardBundle>(5 * 60_000, 2000);
const grantedSoloRecord = new TtlCache<{
  updated: boolean;
  best: number;
}>(5 * 60_000, 2000);

export function peekGrantedSoloRewards(matchId: string) {
  return grantedSoloRewards.get(matchId) ?? null;
}

export function peekGrantedSoloRecord(matchId: string) {
  return grantedSoloRecord.get(matchId) ?? null;
}

export type SoloFinishResult = {
  alreadyDone: boolean;
  score: number;
  correctCount: number;
  wrongCount: number;
  rewards: RewardBundle | null;
  record: {
    updated: boolean;
    soloBestScore?: number;
    higherBestStreak?: number;
  } | null;
  missionsTouched: string[];
  clubPath: ClubPathRunOutcome | null;
};

async function clubPathForFinishedMatch(opts: {
  userId: string;
  categorySlug: string | null;
  ruleVersion: string | null;
  correctCount: number;
  attemptCount: number;
  wrongCount: number;
}): Promise<ClubPathRunOutcome | null> {
  if (!opts.categorySlug || !isClubRule(opts.ruleVersion)) return null;
  const khan = parseClubKhan(opts.ruleVersion) ?? 1;
  const cfg = await getGameConfig();
  const maxWrongs = Math.max(1, Math.min(10, cfg.clubMaxWrongs || 3));
  return clubPathOutcomeSnapshot({
    userId: opts.userId,
    categorySlug: opts.categorySlug,
    khan,
    correctCount: opts.correctCount,
    attemptCount: opts.attemptCount,
    wrongCount: opts.wrongCount,
    maxWrongs,
  });
}


export async function computeSoloDisplayRewards(opts: {
  rule: string;
  correctCount: number;
  categorySlug: string | null;
}): Promise<RewardBundle> {
  const isDaily = opts.rule.startsWith("daily");
  const isPractice = isPracticeRule(opts.rule);
  const isVisionEarly = isVisionRule(opts.rule);
  const isPenaltyEarly = opts.rule.startsWith("penalty");
  const balance = await loadBalanceConfig();
  const zeroRewards: RewardBundle = { xp: 0, coin: 0, money: 0, fan: 0 };
  const isClub = Boolean(opts.categorySlug?.startsWith("club-"));
  if (isPractice || (isClub && opts.correctCount <= 0)) return zeroRewards;
  if (isDaily) return dailyRewardBundle(opts.correctCount);
  if (isVisionEarly) {
    return visionRewards(opts.correctCount, balance, {
      minCorrect: isPenaltyEarly
        ? Math.min(3, balance.visionCoinMinCorrect)
        : balance.visionCoinMinCorrect,
    });
  }
  return soloRewards(opts.correctCount, balance);
}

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
  const [correctCount, answeredCount] = await Promise.all([
    prisma.matchTurn.count({
      where: { matchId: opts.matchId, seat: 0, isCorrect: true },
    }),
    prisma.matchTurn.count({
      where: { matchId: opts.matchId, seat: 0, answeredAt: { not: null } },
    }),
  ]);
  const wrongCount = Math.max(0, answeredCount - correctCount);
  const rule = match.ruleVersion || "classic-v1";

  if (match.status === "COMPLETED") {
    // Prefer the exact bundle granted on first finish (includes record coin bonus).
    const displayRewards =
      grantedSoloRewards.get(opts.matchId) ??
      (await computeSoloDisplayRewards({
        rule,
        correctCount,
        categorySlug: match.categorySlug,
      }));
    return {
      alreadyDone: true,
      score: player.score,
      correctCount,
      wrongCount,
      rewards: displayRewards,
      record: null,
      missionsTouched: [],
      clubPath: await clubPathForFinishedMatch({
        userId: opts.userId,
        categorySlug: match.categorySlug,
        ruleVersion: rule,
        correctCount,
        attemptCount: answeredCount,
        wrongCount,
      }),
    };
  }

  if (match.status !== "PLAYING") {
    throw Object.assign(new Error("مچ قابل اتمام نیست"), { status: 400 });
  }

  const isDaily = rule.startsWith("daily");
  const isPractice = isPracticeRule(rule);
  const zeroRewards: RewardBundle = { xp: 0, coin: 0, money: 0, fan: 0 };
  // Failed club khan with zero correct → no participation payout (QA 0.035).
  let rewards: RewardBundle = await computeSoloDisplayRewards({
    rule,
    correctCount,
    categorySlug: match.categorySlug,
  });

  let didComplete = false;
  // Remote Postgres round-trips can exceed Prisma's 5s interactive default.
  await prisma.$transaction(
    async (tx) => {
      const marked = await tx.match.updateMany({
        where: { id: match.id, status: "PLAYING" },
        data: { status: "COMPLETED" },
      });
      if (marked.count === 0) return;
      didComplete = true;

      await tx.matchPlayer.update({
        where: { id: player.id },
        data: { finished: true },
      });
      await storeSeatRewards(tx, player.id, isPractice ? zeroRewards : rewards);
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
    },
    { maxWait: 15_000, timeout: 20_000 },
  );

  // Lost the complete race — another request already finalized side-effects.
  if (!didComplete) {
    const fresh = await prisma.match.findUnique({ where: { id: match.id } });
    if (fresh?.status !== "COMPLETED") {
      throw Object.assign(new Error("اتمام مچ ناموفق"), { status: 500 });
    }
    const displayRewards =
      grantedSoloRewards.get(opts.matchId) ??
      (await computeSoloDisplayRewards({
        rule,
        correctCount,
        categorySlug: match.categorySlug,
      }));
    return {
      alreadyDone: true,
      score: player.score,
      correctCount,
      wrongCount,
      rewards: displayRewards,
      record: null,
      missionsTouched: [],
      clubPath: await clubPathForFinishedMatch({
        userId: opts.userId,
        categorySlug: match.categorySlug,
        ruleVersion: rule,
        correctCount,
        attemptCount: answeredCount,
        wrongCount,
      }),
    };
  }

  if (isPractice) {
    grantedSoloRewards.set(opts.matchId, zeroRewards);
    grantedSoloRecord.set(opts.matchId, { updated: false, best: 0 });
    return {
      alreadyDone: false,
      score: player.score,
      correctCount,
      wrongCount,
      rewards: zeroRewards,
      record: null,
      missionsTouched: [],
      clubPath: null,
    };
  }

  {
    const { markFirstOfficialMatch } = await import("@/lib/onboarding");
    await markFirstOfficialMatch({
      userId: opts.userId,
      matchKind: isDaily ? "DAILY" : "SOLO",
    });
  }

  let record: SoloFinishResult["record"] = null;
  const isClub = isClubRule(rule);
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
  const balance = await loadBalanceConfig();

  if (isClassic && !isDaily && !isCup) {
    record = await updateSoloBestScore(opts.userId, player.score);
    // Skill gate: Solo coin is low by default; new personal record unlocks a bonus.
    if (record?.updated && balance.soloRecordCoinBonus > 0 && !isPractice) {
      await prisma.user.update({
        where: { id: opts.userId },
        data: { coin: { increment: balance.soloRecordCoinBonus } },
      });
      rewards = {
        ...rewards,
        coin: rewards.coin + balance.soloRecordCoinBonus,
      };
      await storeSeatRewards(prisma, player.id, rewards);
    }
  } else if (isHigherSuddenRule(rule)) {
    record = await updateHigherBestStreak(opts.userId, correctCount);
  }

  if (record) {
    grantedSoloRecord.set(opts.matchId, {
      updated: Boolean(record.updated),
      best: record.soloBestScore ?? record.higherBestStreak ?? 0,
    });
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

  let clubPath: SoloFinishResult["clubPath"] = null;
  if (isClub && match.categorySlug && !isDaily) {
    const khan = parseClubKhan(rule) ?? 1;
    const cfg = await getGameConfig();
    const maxWrongs = Math.max(1, Math.min(10, cfg.clubMaxWrongs || 3));
    clubPath = await creditClubPathRun({
      userId: opts.userId,
      categorySlug: match.categorySlug,
      correctCount,
      attemptCount: answeredCount,
      wrongCount,
      khan,
      maxWrongs,
    });
  } else if (
    isClassic &&
    !isDaily &&
    !isCup &&
    match.categorySlug &&
    correctCount + answeredCount > 0
  ) {
    // Generic classic category filter — keep lifetime stats warm for hub medals.
    const category = await prisma.category.findUnique({
      where: { slug: match.categorySlug },
      select: { id: true, kind: true },
    });
    if (category && category.kind !== "CLUB") {
      await prisma.playerCategoryStat.upsert({
        where: {
          userId_categoryId: { userId: opts.userId, categoryId: category.id },
        },
        create: {
          userId: opts.userId,
          categoryId: category.id,
          attemptCount: answeredCount,
          correctCount,
          roundsPlayed: 1,
        },
        update: {
          attemptCount: { increment: answeredCount },
          correctCount: { increment: correctCount },
          roundsPlayed: { increment: 1 },
        },
      });
    }
  }

  const bumped = await bumpMissions(opts.userId, {
    classicMatch: (isClassic && !isDaily && !isCup) || isCup ? 1 : 0,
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

  grantedSoloRewards.set(opts.matchId, rewards);
  await storeSeatRewards(prisma, player.id, rewards);

  return {
    alreadyDone: false,
    score: player.score,
    correctCount,
    wrongCount,
    rewards,
    record,
    missionsTouched: bumped.touched,
    clubPath,
  };
}
