/**
 * First-week player summary — eligible Tehran days 6–14 after signup.
 */

import { prisma } from "@/lib/db";
import { dayKeyDiff } from "@/lib/retention";
import { periodKeyFor } from "@/lib/mission-period";
import {
  WEEK1_ELIGIBLE_FROM_DAY,
  WEEK1_ELIGIBLE_UNTIL_DAY,
  WEEK1_SUMMARY_REWARD,
} from "@/lib/onboarding-constants";
import { recordProductEvent } from "@/lib/product-events";

export type Week1Summary = {
  eligible: boolean;
  claimed: boolean;
  daysSinceSignup: number;
  reward: typeof WEEK1_SUMMARY_REWARD;
  stats: {
    matches: number;
    correctAnswers: number;
    starterClaimed: number;
    starterTotal: number;
    streakBest: number;
    level: number;
    xp: number;
  };
};

export async function getWeek1Summary(userId: string): Promise<Week1Summary> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      createdAt: true,
      week1SummaryClaimedAt: true,
      loginStreakBest: true,
      level: true,
      xp: true,
    },
  });
  if (!user) {
    throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
  }

  const today = periodKeyFor("daily");
  const createdKey = periodKeyFor("daily", user.createdAt);
  const daysSinceSignup = Math.max(0, dayKeyDiff(createdKey, today));
  const eligible =
    !user.week1SummaryClaimedAt &&
    daysSinceSignup >= WEEK1_ELIGIBLE_FROM_DAY &&
    daysSinceSignup <= WEEK1_ELIGIBLE_UNTIL_DAY;

  const [matches, seatRows, starterClaimed, starterTotal] = await Promise.all([
    prisma.matchPlayer.count({
      where: {
        userId,
        finished: true,
        match: { status: "COMPLETED" },
      },
    }),
    prisma.matchPlayer.findMany({
      where: { userId, finished: true },
      select: { matchId: true, seat: true },
    }),
    prisma.userMission.count({
      where: {
        userId,
        claimed: true,
        periodKey: "starter",
      },
    }),
    prisma.missionDefinition.count({
      where: { period: "starter", isActive: true },
    }),
  ]);

  const correctAnswers =
    seatRows.length === 0
      ? 0
      : await prisma.matchTurn.count({
          where: {
            isCorrect: true,
            OR: seatRows.map((s) => ({ matchId: s.matchId, seat: s.seat })),
          },
        });

  return {
    eligible,
    claimed: Boolean(user.week1SummaryClaimedAt),
    daysSinceSignup,
    reward: WEEK1_SUMMARY_REWARD,
    stats: {
      matches,
      correctAnswers,
      starterClaimed,
      starterTotal,
      streakBest: user.loginStreakBest,
      level: user.level,
      xp: user.xp,
    },
  };
}

export async function markWeek1Seen(userId: string) {
  const updated = await prisma.user.updateMany({
    where: { id: userId, week1SummarySeenAt: null },
    data: { week1SummarySeenAt: new Date() },
  });
  if (updated.count > 0) {
    await recordProductEvent({
      name: "week1_summary_view",
      userId,
      props: { source: "home" },
    });
  }
}

export async function claimWeek1Summary(userId: string) {
  const summary = await getWeek1Summary(userId);
  if (summary.claimed) {
    throw Object.assign(new Error("قبلاً دریافت شده"), { status: 409 });
  }
  if (!summary.eligible) {
    throw Object.assign(new Error("هنوز موعد خلاصه هفته اول نیست"), {
      status: 400,
    });
  }

  const reward = WEEK1_SUMMARY_REWARD;
  const marked = await prisma.user.updateMany({
    where: { id: userId, week1SummaryClaimedAt: null },
    data: {
      week1SummaryClaimedAt: new Date(),
      week1SummarySeenAt: new Date(),
      xp: { increment: reward.xp },
      coin: { increment: reward.coin },
      money: { increment: reward.money },
    },
  });
  if (marked.count === 0) {
    throw Object.assign(new Error("قبلاً دریافت شده"), { status: 409 });
  }

  await recordProductEvent({
    name: "week1_summary_claim",
    userId,
    props: {
      source: "home",
      rewardXp: reward.xp,
      rewardMoney: reward.money,
      matches: summary.stats.matches,
      correctAnswers: summary.stats.correctAnswers,
      starterClaimed: summary.stats.starterClaimed,
      streakBest: summary.stats.streakBest,
      level: summary.stats.level,
    },
  });

  return { ok: true as const, reward, stats: summary.stats };
}
