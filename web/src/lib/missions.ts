import type { MissionDefinition } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getGameConfig } from "@/lib/game-config";
import { periodKeyFor } from "@/lib/mission-period";
import { TtlCache } from "@/lib/ttl-cache";
import { levelFromXp } from "@/lib/vault";

export { periodKeyFor } from "@/lib/mission-period";

const missionDefsCache = new TtlCache<MissionDefinition[]>(120_000, 8);
const missionsListCache = new TtlCache<{
  daily: ReturnType<typeof mapMissionItems>["daily"];
  weekly: ReturnType<typeof mapMissionItems>["weekly"];
  starter: ReturnType<typeof mapMissionItems>["starter"];
}>(10_000, 400);

export function invalidateMissionsListCache(userId?: string) {
  if (!userId) {
    missionsListCache.clear();
    missionDefsCache.clear();
    return;
  }
  missionsListCache.delete(userId);
}

async function getActiveMissionDefs() {
  return missionDefsCache.getOrLoad("active", () =>
    prisma.missionDefinition.findMany({ where: { isActive: true } }),
  );
}

function mapMissionItems(
  defs: MissionDefinition[],
  rows: {
    missionId: string;
    periodKey: string;
    progress: number;
    completed: boolean;
    claimed: boolean;
  }[],
) {
  const byMission = new Map(rows.map((r) => [r.missionId, r]));
  const items = defs.map((def) => {
    const row = byMission.get(def.id);
    const progress = row?.progress ?? 0;
    const completed = Boolean(row?.completed) || progress >= def.target;
    const claimed = Boolean(row?.claimed);
    return {
      id: def.id,
      code: def.code,
      title: def.titleFa,
      hint: metricHint(def.metric, def.metricValue),
      period: def.period as "daily" | "weekly" | "starter",
      metric: def.metric,
      progress: Math.min(progress, def.target),
      target: def.target,
      xp: def.xpReward,
      coin: def.coinReward,
      money: def.moneyReward,
      done: completed,
      claimed,
      periodKey: row?.periodKey ?? periodKeyFor(def.period),
    };
  });
  return {
    daily: items.filter((i) => i.period === "daily"),
    weekly: items.filter((i) => i.period === "weekly"),
    starter: items.filter((i) => i.period === "starter"),
  };
}

export type MissionMetric =
  | "classic_match"
  | "ranked_match"
  | "ranked_win"
  | "correct_answers"
  | "solo_score_ge"
  | "career_match"
  | "higher_match"
  | "mystery_match"
  | "content_mode_match"
  | "daily_challenge"
  | "missing_match"
  | "kit_match"
  | "logo_match"
  | "silhouette_match"
  | "stadium_match"
  | "speed_match"
  | "survival_match"
  | "streak_match"
  | "marathon_match"
  | "penalty_match"
  | "vision_match"
  | "tactical_match"
  | "category_correct"
  | "category_round_win"
  | "duel_match"
  | "favorite_club"
  | "return_day";

export type MissionEvents = {
  classicMatch?: number;
  rankedMatch?: number;
  rankedWin?: number;
  correctAnswers?: number;
  soloScore?: number;
  careerMatch?: number;
  higherMatch?: number;
  mysteryMatch?: number;
  contentModeMatch?: number;
  dailyChallenge?: number;
  missingMatch?: number;
  kitMatch?: number;
  logoMatch?: number;
  silhouetteMatch?: number;
  stadiumMatch?: number;
  speedMatch?: number;
  survivalMatch?: number;
  streakMatch?: number;
  marathonMatch?: number;
  penaltyMatch?: number;
  visionMatch?: number;
  tacticalMatch?: number;
  /** Any completed duel (friendly or ranked). */
  duelMatch?: number;
  /** Set favorite club during onboarding / profile. */
  favoriteClub?: number;
  /** Returned on a later calendar day after signup. */
  returnDay?: number;
  /** Correct answers counted toward a specific category slug. */
  categoryCorrectBySlug?: Record<string, number>;
  /** Tactical round wins by category slug. */
  categoryRoundWinsBySlug?: Record<string, number>;
  /** Any-category correct answers (sum). */
  categoryCorrect?: number;
  /** Any-category tactical round wins. */
  categoryRoundWin?: number;
};

export { levelFromXp } from "@/lib/vault";

async function xpPerLevelFromConfig() {
  const cfg = await getGameConfig();
  return cfg.xpPerLevel;
}

function parseCategoryMetric(metric: string): { kind: "correct" | "round_win"; slug: string } | null {
  if (metric.startsWith("category_correct:")) {
    const slug = metric.slice("category_correct:".length).trim();
    return slug ? { kind: "correct", slug } : null;
  }
  if (metric.startsWith("category_round_win:")) {
    const slug = metric.slice("category_round_win:".length).trim();
    return slug ? { kind: "round_win", slug } : null;
  }
  return null;
}

function eventDelta(metric: string, events: MissionEvents): number | null {
  const cat = parseCategoryMetric(metric);
  if (cat) {
    if (cat.kind === "correct") {
      return events.categoryCorrectBySlug?.[cat.slug] ?? 0;
    }
    return events.categoryRoundWinsBySlug?.[cat.slug] ?? 0;
  }

  switch (metric as MissionMetric) {
    case "classic_match":
      return events.classicMatch ?? 0;
    case "ranked_match":
      return events.rankedMatch ?? 0;
    case "ranked_win":
      return events.rankedWin ?? 0;
    case "correct_answers":
      return events.correctAnswers ?? 0;
    case "career_match":
      return events.careerMatch ?? 0;
    case "higher_match":
      return events.higherMatch ?? 0;
    case "mystery_match":
      return events.mysteryMatch ?? 0;
    case "content_mode_match":
      return events.contentModeMatch ?? 0;
    case "daily_challenge":
      return events.dailyChallenge ?? 0;
    case "missing_match":
      return events.missingMatch ?? 0;
    case "kit_match":
      return events.kitMatch ?? 0;
    case "logo_match":
      return events.logoMatch ?? 0;
    case "silhouette_match":
      return events.silhouetteMatch ?? 0;
    case "stadium_match":
      return events.stadiumMatch ?? 0;
    case "speed_match":
      return events.speedMatch ?? 0;
    case "survival_match":
      return events.survivalMatch ?? 0;
    case "streak_match":
      return events.streakMatch ?? 0;
    case "marathon_match":
      return events.marathonMatch ?? 0;
    case "penalty_match":
      return events.penaltyMatch ?? 0;
    case "vision_match":
      return events.visionMatch ?? 0;
    case "tactical_match":
      return events.tacticalMatch ?? 0;
    case "category_correct":
      return events.categoryCorrect ?? 0;
    case "category_round_win":
      return events.categoryRoundWin ?? 0;
    case "duel_match":
      return events.duelMatch ?? 0;
    case "favorite_club":
      return events.favoriteClub ?? 0;
    case "return_day":
      return events.returnDay ?? 0;
    case "solo_score_ge":
      return null; // handled separately
    default:
      return 0;
  }
}

async function ensureProgressRows(userId: string) {
  const defs = await getActiveMissionDefs();
  if (!defs.length) return { defs, rows: [] as {
    missionId: string;
    periodKey: string;
    progress: number;
    completed: boolean;
    claimed: boolean;
  }[] };

  const periodKeys = [...new Set(defs.map((d) => periodKeyFor(d.period)))];
  const existing = await prisma.userMission.findMany({
    where: {
      userId,
      periodKey: { in: periodKeys },
      missionId: { in: defs.map((d) => d.id) },
    },
    select: {
      missionId: true,
      periodKey: true,
      progress: true,
      completed: true,
      claimed: true,
    },
  });

  if (existing.length < defs.length) {
    await prisma.userMission.createMany({
      data: defs.map((def) => ({
        userId,
        missionId: def.id,
        periodKey: periodKeyFor(def.period),
        progress: 0,
        completed: false,
        claimed: false,
      })),
      skipDuplicates: true,
    });
    const rows = await prisma.userMission.findMany({
      where: {
        userId,
        periodKey: { in: periodKeys },
        missionId: { in: defs.map((d) => d.id) },
      },
      select: {
        missionId: true,
        periodKey: true,
        progress: true,
        completed: true,
        claimed: true,
      },
    });
    return { defs, rows };
  }

  return { defs, rows: existing };
}

export async function listMissionsForUser(userId: string) {
  return missionsListCache.getOrLoad(userId, async () => {
    const { defs, rows } = await ensureProgressRows(userId);
    return mapMissionItems(defs, rows);
  });
}

const CATEGORY_TITLE_FA: Record<string, string> = {
  iran: "فوتبال ایران",
  "world-cup": "جام جهانی",
  ucl: "لیگ قهرمانان",
  legends: "اسطوره‌ها",
  "premier-league": "پریمیرلیگ",
  "team-melli": "تیم ملی",
};

function metricHint(metric: string, metricValue: number) {
  const cat = parseCategoryMetric(metric);
  if (cat?.kind === "correct") {
    return `پاسخ صحیح در ${CATEGORY_TITLE_FA[cat.slug] ?? cat.slug}`;
  }
  if (cat?.kind === "round_win") {
    return `برد راند تاکتیک در ${CATEGORY_TITLE_FA[cat.slug] ?? cat.slug}`;
  }

  switch (metric) {
    case "classic_match":
      return "سولو کلاسیک یا کاپ هفته";
    case "ranked_match":
      return "دوئل رتبه‌ای معتبر";
    case "ranked_win":
      return "برد رتبه‌ای این دوره";
    case "correct_answers":
      return "پاسخ صحیح در مود رسمی";
    case "solo_score_ge":
      return "";
    case "mystery_match":
      return "من کی‌ام؟ کامل";
    case "tactical_match":
      return "";
    case "category_correct":
      return "پاسخ صحیح در هر دسته";
    case "category_round_win":
      return "برد راند تاکتیک";
    case "speed_match":
    case "survival_match":
    case "streak_match":
    case "marathon_match":
    case "penalty_match":
    case "missing_match":
    case "kit_match":
    case "logo_match":
    case "silhouette_match":
    case "stadium_match":
    case "career_match":
    case "vision_match":
    case "higher_match":
    case "content_mode_match":
    case "daily_challenge":
      return "";
    case "duel_match":
      return "دوئل دوستانه یا رتبه‌ای";
    case "favorite_club":
      return "تیم محبوبت را انتخاب کن";
    case "return_day":
      return "روز بعد از ثبت‌نام برگرد";
    default:
      return "";
  }
}

/** Apply match outcomes to active mission counters for the current period. */
export async function bumpMissions(userId: string, events: MissionEvents) {
  const { defs } = await ensureProgressRows(userId);
  invalidateMissionsListCache(userId);
  const touched: string[] = [];

  for (const def of defs) {
    const periodKey = periodKeyFor(def.period);
    const row = await prisma.userMission.findUnique({
      where: {
        userId_missionId_periodKey: {
          userId,
          missionId: def.id,
          periodKey,
        },
      },
    });
    if (!row || row.claimed) continue;

    let next = row.progress;

    if (def.metric === "solo_score_ge") {
      const score = events.soloScore ?? 0;
      if (score >= def.metricValue) next = def.target;
    } else {
      const delta = eventDelta(def.metric, events) ?? 0;
      if (delta <= 0) continue;
      next = Math.min(def.target, row.progress + delta);
    }

    if (next === row.progress) continue;

    await prisma.userMission.update({
      where: { id: row.id },
      data: {
        progress: next,
        completed: next >= def.target,
      },
    });
    touched.push(def.code);
  }

  // Featured weekly category cup — credit corrects for this week's slug.
  if (events.categoryCorrectBySlug && Object.keys(events.categoryCorrectBySlug).length) {
    try {
      const { creditWeeklyCupFromCategoryEvents } = await import("@/lib/weekly-cup");
      await creditWeeklyCupFromCategoryEvents(userId, events.categoryCorrectBySlug);
    } catch {
      /* cup tables may not be migrated yet */
    }
  }

  return { touched };
}

export async function claimMission(opts: { userId: string; missionId: string }) {
  invalidateMissionsListCache(opts.userId);
  const def = await prisma.missionDefinition.findFirst({
    where: { id: opts.missionId, isActive: true },
  });
  if (!def) throw Object.assign(new Error("مأموریت پیدا نشد"), { status: 404 });

  const periodKey = periodKeyFor(def.period);
  const row = await prisma.userMission.findUnique({
    where: {
      userId_missionId_periodKey: {
        userId: opts.userId,
        missionId: def.id,
        periodKey,
      },
    },
  });
  if (!row) throw Object.assign(new Error("پیشرفت پیدا نشد"), { status: 404 });
  if (row.claimed) throw Object.assign(new Error("قبلاً دریافت شده"), { status: 409 });
  if (!row.completed && row.progress < def.target) {
    throw Object.assign(new Error("هنوز کامل نشده"), { status: 400 });
  }

  const rewards = {
    xp: def.xpReward,
    coin: def.coinReward,
    money: def.moneyReward,
  };

  const user = await prisma.$transaction(async (tx) => {
    const claimed = await tx.userMission.updateMany({
      where: { id: row.id, claimed: false },
      data: { claimed: true, completed: true, progress: def.target },
    });
    if (claimed.count === 0) {
      throw Object.assign(new Error("قبلاً دریافت شده"), { status: 409 });
    }
    return tx.user.update({
      where: { id: opts.userId },
      data: {
        xp: { increment: rewards.xp },
        coin: { increment: rewards.coin },
        money: { increment: rewards.money },
      },
      select: { id: true, xp: true, coin: true, money: true, level: true },
    });
  });

  const level = levelFromXp(user.xp, await xpPerLevelFromConfig());
  if (level !== user.level) {
    await prisma.user.update({ where: { id: user.id }, data: { level } });
  }

  return {
    missionId: def.id,
    code: def.code,
    rewards,
    user: { ...user, level },
  };
}

export async function claimAllReady(userId: string) {
  const { daily, weekly, starter } = await listMissionsForUser(userId);
  const ready = [...starter, ...daily, ...weekly].filter((m) => m.done && !m.claimed);
  const claimed = [];
  for (const m of ready) {
    claimed.push(await claimMission({ userId, missionId: m.id }));
  }
  return { claimed };
}

export async function updateSoloBestScore(userId: string, score: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { soloBestScore: true },
  });
  if (!user) return { updated: false, soloBestScore: 0 };
  if (score <= user.soloBestScore) {
    return { updated: false, soloBestScore: user.soloBestScore };
  }
  const next = await prisma.user.update({
    where: { id: userId },
    data: { soloBestScore: score },
    select: { soloBestScore: true },
  });
  return { updated: true, soloBestScore: next.soloBestScore };
}

export async function updateHigherBestStreak(userId: string, streak: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { higherBestStreak: true },
  });
  if (!user) return { updated: false, higherBestStreak: 0 };
  if (streak <= user.higherBestStreak) {
    return { updated: false, higherBestStreak: user.higherBestStreak };
  }
  const next = await prisma.user.update({
    where: { id: userId },
    data: { higherBestStreak: streak },
    select: { higherBestStreak: true },
  });
  return { updated: true, higherBestStreak: next.higherBestStreak };
}

export async function syncUserLevel(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { xp: true, level: true },
  });
  if (!user) return null;
  const level = levelFromXp(user.xp, await xpPerLevelFromConfig());
  if (level !== user.level) {
    return prisma.user.update({
      where: { id: userId },
      data: { level },
      select: { level: true, xp: true },
    });
  }
  return { level: user.level, xp: user.xp };
}
