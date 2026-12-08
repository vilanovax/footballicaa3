import { prisma } from "@/lib/db";
import {
  findPlayableQuestions,
  pickRandom,
  poolTakeFor,
  toClientQuestion,
} from "@/lib/content";
import { resolveAvatarKey } from "@/lib/avatars";
import { periodKeyFor } from "@/lib/missions";

export const WEEKLY_CUP_RULE = "weekly-cup-v1";
export const WEEKLY_CUP_Q = 10;

const CUP_THEMES = [
  { slug: "legends", titleFa: "اسطوره‌ها" },
  { slug: "world-cup", titleFa: "جام جهانی" },
  { slug: "team-melli", titleFa: "تیم ملی" },
  { slug: "ucl", titleFa: "لیگ قهرمانان" },
  { slug: "iran", titleFa: "فوتبال ایران" },
  { slug: "premier-league", titleFa: "پریمیرلیگ" },
  { slug: "la-liga", titleFa: "لالیگا" },
  { slug: "serie-a", titleFa: "سری‌آ" },
  { slug: "bundesliga", titleFa: "بوندس‌لیگا" },
  { slug: "derbies", titleFa: "دربی‌ها" },
  { slug: "goalkeepers", titleFa: "دروازه‌بان‌ها" },
  { slug: "asia", titleFa: "فوتبال آسیا" },
] as const;

export function isWeeklyCupRule(rule: string | null | undefined) {
  return (rule ?? "").startsWith("weekly-cup");
}

export function weeklyCupWeekKey(now = new Date()) {
  return periodKeyFor("weekly", now);
}

function themeForWeekKey(weekKey: string) {
  const seed = [...weekKey].reduce((a, c) => a + c.charCodeAt(0), 0);
  return CUP_THEMES[seed % CUP_THEMES.length]!;
}

/** Next Tehran Monday 00:00-ish as ISO — best-effort for UI countdown. */
export function nextWeeklyCupResetIso(now = new Date()) {
  const weekKey = weeklyCupWeekKey(now);
  // Advance day-by-day until week key changes (max 8 steps).
  for (let i = 1; i <= 8; i++) {
    const probe = new Date(now.getTime() + i * 86_400_000);
    if (weeklyCupWeekKey(probe) !== weekKey) {
      const tehran = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Tehran",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(probe);
      return `${tehran}T00:30:00+03:30`;
    }
  }
  return new Date(now.getTime() + 7 * 86_400_000).toISOString();
}

export async function ensureWeeklyCupWeek(now = new Date()) {
  const weekKey = weeklyCupWeekKey(now);
  const existing = await prisma.weeklyCupWeek.findUnique({ where: { weekKey } });
  if (existing) return existing;

  const theme = themeForWeekKey(weekKey);
  try {
    return await prisma.weeklyCupWeek.create({
      data: {
        weekKey,
        categorySlug: theme.slug,
        titleFa: theme.titleFa,
      },
    });
  } catch {
    const again = await prisma.weeklyCupWeek.findUnique({ where: { weekKey } });
    if (again) return again;
    throw Object.assign(new Error("ساخت کاپ هفتگی ناموفق"), { status: 500 });
  }
}

export async function creditWeeklyCupFromCategoryEvents(
  userId: string,
  bySlug: Record<string, number> | undefined,
) {
  if (!bySlug) return null;
  const week = await ensureWeeklyCupWeek();
  const delta = bySlug[week.categorySlug] ?? 0;
  if (delta <= 0) return null;

  const existing = await prisma.weeklyCupScore.findUnique({
    where: { weekKey_userId: { weekKey: week.weekKey, userId } },
  });
  if (!existing) {
    await prisma.weeklyCupScore.create({
      data: {
        weekKey: week.weekKey,
        userId,
        correctCount: delta,
        attemptCount: 1,
        bestCorrect: delta,
      },
    });
  } else {
    await prisma.weeklyCupScore.update({
      where: { id: existing.id },
      data: {
        correctCount: { increment: delta },
        attemptCount: { increment: 1 },
        bestCorrect: Math.max(existing.bestCorrect, delta),
      },
    });
  }

  return { weekKey: week.weekKey, slug: week.categorySlug, delta };
}

export async function getWeeklyCupStatus(opts: { userId?: string | null }) {
  const week = await ensureWeeklyCupWeek();
  const [totalPlayers, me, top] = await Promise.all([
    prisma.weeklyCupScore.count({ where: { weekKey: week.weekKey } }),
    opts.userId
      ? prisma.weeklyCupScore.findUnique({
          where: { weekKey_userId: { weekKey: week.weekKey, userId: opts.userId } },
        })
      : null,
    prisma.weeklyCupScore.findMany({
      where: { weekKey: week.weekKey },
      orderBy: [{ correctCount: "desc" }, { bestCorrect: "desc" }, { updatedAt: "asc" }],
      take: 20,
      include: {
        user: { select: { id: true, displayName: true, avatarKey: true } },
      },
    }),
  ]);

  let myRank: number | null = null;
  if (me && opts.userId) {
    const better = await prisma.weeklyCupScore.count({
      where: {
        weekKey: week.weekKey,
        OR: [
          { correctCount: { gt: me.correctCount } },
          {
            correctCount: me.correctCount,
            bestCorrect: { gt: me.bestCorrect },
          },
          {
            correctCount: me.correctCount,
            bestCorrect: me.bestCorrect,
            updatedAt: { lt: me.updatedAt },
          },
        ],
      },
    });
    myRank = better + 1;
  }

  return {
    weekKey: week.weekKey,
    categorySlug: week.categorySlug,
    titleFa: week.titleFa,
    resetsAt: nextWeeklyCupResetIso(),
    questionCount: WEEKLY_CUP_Q,
    totalPlayers,
    me: me
      ? {
          correctCount: me.correctCount,
          attemptCount: me.attemptCount,
          bestCorrect: me.bestCorrect,
          rank: myRank,
        }
      : null,
    board: top.map((row, i) => ({
      rank: i + 1,
      userId: row.userId,
      name: row.user.displayName,
      avatarKey: resolveAvatarKey(row.user.avatarKey, row.userId),
      correctCount: row.correctCount,
      bestCorrect: row.bestCorrect,
      attemptCount: row.attemptCount,
      me: opts.userId === row.userId,
    })),
  };
}

export async function startWeeklyCupAttempt(opts: { userId: string }) {
  const week = await ensureWeeklyCupWeek();
  const pool = await findPlayableQuestions({
    market: "IR",
    locale: "fa",
    categorySlugs: [week.categorySlug],
    template: "CLASSIC_MCQ",
    take: poolTakeFor(40),
  });
  if (pool.length < Math.min(5, WEEKLY_CUP_Q)) {
    throw Object.assign(
      new Error(`سؤال کافی برای «${week.titleFa}» نیست (${pool.length})`),
      { status: 400 },
    );
  }
  const picked = pickRandom(pool, Math.min(WEEKLY_CUP_Q, pool.length));

  const match = await prisma.match.create({
    data: {
      kind: "SOLO",
      status: "PLAYING",
      ruleVersion: WEEKLY_CUP_RULE,
      questionCount: picked.length,
      players: { create: { userId: opts.userId, seat: 0, isBot: false } },
      turns: {
        create: picked.map((q, index) => ({
          seat: 0,
          questionIndex: index,
          questionId: q.id,
        })),
      },
    },
  });

  return {
    matchId: match.id,
    weekKey: week.weekKey,
    categorySlug: week.categorySlug,
    categoryTitle: week.titleFa,
    ruleVersion: WEEKLY_CUP_RULE,
    questionCount: picked.length,
    secondsPerQuestion: 15,
    questions: picked.map((q, index) => toClientQuestion(q, index)),
  };
}
