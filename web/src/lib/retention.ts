import { prisma } from "@/lib/db";
import { periodKeyFor, syncUserLevel } from "@/lib/missions";
import type { RewardBundle } from "@/lib/balance";
import { TtlCache } from "@/lib/ttl-cache";

const COMEBACK_GAP_DAYS = 3;

export type RetentionStatus = {
  dayKey: string;
  streak: number;
  streakBest: number;
  checkedInToday: boolean;
  /** Login reward available to claim (after sync for today). */
  canCheckIn: boolean;
  checkInReward: RewardBundle;
  comeback: null | {
    available: boolean;
    gapDays: number;
    reward: RewardBundle;
  };
};

const retentionCache = new TtlCache<RetentionStatus>(15_000, 400);

export function invalidateRetentionCache(userId?: string) {
  if (!userId) {
    retentionCache.clear();
    return;
  }
  retentionCache.delete(userId);
}

function tehranDayKey(now = new Date()) {
  return periodKeyFor("daily", now);
}

/** Calendar day difference between two YYYY-MM-DD keys (b - a). */
export function dayKeyDiff(fromKey: string, toKey: string): number {
  const [ay, am, ad] = fromKey.split("-").map(Number);
  const [by, bm, bd] = toKey.split("-").map(Number);
  const a = Date.UTC(ay!, am! - 1, ad!);
  const b = Date.UTC(by!, bm! - 1, bd!);
  return Math.round((b - a) / 86_400_000);
}

/** Streak-scaled daily check-in loot (caps at day 7). */
export function checkInRewardForStreak(streak: number): RewardBundle {
  const day = Math.max(1, Math.min(7, streak || 1));
  return {
    xp: 10 + day * 6,
    coin: 2 + day * 2,
    money: 20 + day * 10,
    fan: 0,
  };
}

export function comebackRewardBundle(): RewardBundle {
  return { xp: 80, coin: 20, money: 150, fan: 5 };
}

/**
 * Idempotent: count today toward login streak.
 * Marks comebackAvailable when gap ≥ 3 days.
 */
export async function syncLoginStreak(userId: string, now = new Date()): Promise<RetentionStatus> {
  const today = tehranDayKey(now);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      loginStreak: true,
      loginStreakBest: true,
      lastLoginDayKey: true,
      checkInDayKey: true,
      comebackAvailable: true,
    },
  });
  if (!user) {
    throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
  }

  let streak = user.loginStreak;
  let best = user.loginStreakBest;
  let lastKey = user.lastLoginDayKey;
  let comebackAvailable = user.comebackAvailable;
  let gapDays = 0;

  let crossedToNewDay = false;
  if (lastKey !== today) {
    crossedToNewDay = true;
    if (!lastKey) {
      streak = 1;
      gapDays = 0;
    } else {
      const gap = dayKeyDiff(lastKey, today);
      gapDays = gap;
      if (gap === 1) {
        streak = Math.max(1, streak) + 1;
      } else if (gap > 1) {
        if (gap >= COMEBACK_GAP_DAYS) {
          comebackAvailable = true;
        }
        streak = 1;
      } else {
        // Clock skew / same or future key — force today
        streak = Math.max(1, streak);
      }
    }
    best = Math.max(best, streak);
    lastKey = today;

    await prisma.user.update({
      where: { id: userId },
      data: {
        loginStreak: streak,
        loginStreakBest: best,
        lastLoginDayKey: today,
        comebackAvailable,
      },
    });
  } else if (comebackAvailable) {
    // Still available from earlier sync this session wave
    gapDays = COMEBACK_GAP_DAYS;
  }

  // Starter mission: return on a later Tehran day after signup.
  if (crossedToNewDay) {
    try {
      const created = await prisma.user.findUnique({
        where: { id: userId },
        select: { createdAt: true },
      });
      if (created) {
        const createdKey = periodKeyFor("daily", created.createdAt);
        if (dayKeyDiff(createdKey, today) >= 1) {
          const { bumpMissions } = await import("@/lib/missions");
          await bumpMissions(userId, { returnDay: 1 });
        }
      }
    } catch {
      /* non-blocking */
    }
  }

  const checkedInToday = user.checkInDayKey === today;
  const reward = checkInRewardForStreak(streak);

  return {
    dayKey: today,
    streak,
    streakBest: best,
    checkedInToday,
    canCheckIn: !checkedInToday,
    checkInReward: reward,
    comeback: comebackAvailable
      ? {
          available: true,
          gapDays: Math.max(gapDays, COMEBACK_GAP_DAYS),
          reward: comebackRewardBundle(),
        }
      : null,
  };
}

export async function getRetentionStatus(userId: string): Promise<RetentionStatus> {
  // Sync on read (idempotent). Cache briefly to avoid repeat remote DB hits on hub nav.
  return retentionCache.getOrLoad(userId, () => syncLoginStreak(userId));
}

export async function claimDailyCheckIn(userId: string) {
  invalidateRetentionCache(userId);
  const status = await syncLoginStreak(userId);
  if (!status.canCheckIn) {
    throw Object.assign(new Error("جایزه ورود امروز را گرفتی"), {
      status: 409,
      code: "CHECKIN_DONE",
    });
  }

  const reward = status.checkInReward;
  await prisma.$transaction(async (tx) => {
    const marked = await tx.user.updateMany({
      where: {
        id: userId,
        OR: [{ checkInDayKey: null }, { checkInDayKey: { not: status.dayKey } }],
      },
      data: {
        checkInDayKey: status.dayKey,
        xp: { increment: reward.xp },
        coin: { increment: reward.coin },
        money: { increment: reward.money },
      },
    });
    if (marked.count === 0) {
      throw Object.assign(new Error("جایزه ورود امروز را گرفتی"), {
        status: 409,
        code: "CHECKIN_DONE",
      });
    }
  });

  await syncUserLevel(userId);
  return {
    ok: true as const,
    reward,
    streak: status.streak,
    streakBest: status.streakBest,
  };
}

export async function claimComeback(userId: string) {
  invalidateRetentionCache(userId);
  const status = await syncLoginStreak(userId);
  if (!status.comeback?.available) {
    throw Object.assign(new Error("جایزه برگشت فعال نیست"), {
      status: 409,
      code: "COMEBACK_NONE",
    });
  }

  const reward = status.comeback.reward;
  await prisma.$transaction(async (tx) => {
    const marked = await tx.user.updateMany({
      where: { id: userId, comebackAvailable: true },
      data: {
        comebackAvailable: false,
        xp: { increment: reward.xp },
        coin: { increment: reward.coin },
        money: { increment: reward.money },
        ...(reward.fan > 0 ? { fan: { increment: reward.fan } } : {}),
      },
    });
    if (marked.count === 0) {
      throw Object.assign(new Error("جایزه برگشت فعال نیست"), {
        status: 409,
        code: "COMEBACK_NONE",
      });
    }
  });

  await syncUserLevel(userId);
  return {
    ok: true as const,
    reward,
    gapDays: status.comeback.gapDays,
  };
}
