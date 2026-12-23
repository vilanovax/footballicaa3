import type { QuestionTemplate } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  findPlayableQuestions,
  pickRandom,
  poolTakeFor,
  toClientQuestion,
  type PlayableQuestion,
} from "@/lib/content";
import { periodKeyFor } from "@/lib/missions";
import { soloRewards, loadBalanceConfig } from "@/lib/balance";
import { getGameConfig } from "@/lib/game-config";
import { startMysterySolo } from "@/lib/mystery/engine";
import {
  isMysteryDailyRule,
  MYSTERY_DAILY_RULE,
  MYSTERY_PUZZLES_DAILY,
} from "@/lib/mystery/types";

export type DailyRotation = {
  template: QuestionTemplate;
  mode:
    | "career"
    | "higher"
    | "classic"
    | "missing"
    | "kit"
    | "logo"
    | "silhouette"
    | "stadium"
    | "mystery";
  titleFa: string;
  titleEn: string;
  blurbFa: string;
  categorySlug?: string;
  visualKind?: "kit" | "logo" | "silhouette" | "stadium";
  questionCount: number;
  secondsPerQuestion: number;
  ruleVersion: string;
  /** Client path when daily is not Arena MCQ (e.g. mystery). */
  playPath?: string;
};

const CLASSIC_THEMES = [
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

/** Deterministic daily rotation from Tehran day key. */
export function dailyRotationForDay(dayKey: string): DailyRotation {
  const seed = [...dayKey].reduce((a, c) => a + c.charCodeAt(0), 0);
  const lane = seed % 9;

  if (lane === 0) {
    return {
      template: "CAREER_PATH",
      mode: "career",
      titleFa: "چالش امروز · مسیر باشگاهی",
      titleEn: "DAILY · CAREER",
      blurbFa: "مسیر باشگاه‌ها را بخوان و بازیکن را حدس بزن",
      questionCount: 8,
      secondsPerQuestion: 12,
      ruleVersion: "daily-career-v1",
    };
  }
  if (lane === 1) {
    return {
      template: "HIGHER_LOWER",
      mode: "higher",
      titleFa: "چالش امروز · بیشتر یا کمتر",
      titleEn: "DAILY · H/L",
      blurbFa: "دو کارت آمار · بدون عدد چالش",
      questionCount: 10,
      secondsPerQuestion: 10,
      ruleVersion: "daily-higher-v1",
    };
  }
  if (lane === 2) {
    return {
      template: "MISSING_XI",
      mode: "missing",
      titleFa: "چالش امروز · ترکیب ناقص",
      titleEn: "DAILY · MISSING XI",
      blurbFa: "۱۰ نفر پر · یک جای خالی را حدس بزن",
      questionCount: 8,
      secondsPerQuestion: 14,
      ruleVersion: "daily-missing-v1",
    };
  }
  if (lane === 3) {
    return {
      template: "VISUAL_ASSET",
      mode: "kit",
      titleFa: "چالش امروز · کیت کوئیز",
      titleEn: "DAILY · KIT",
      blurbFa: "پیراهن مینیمال · باشگاه را حدس بزن",
      visualKind: "kit",
      questionCount: 8,
      secondsPerQuestion: 12,
      ruleVersion: "daily-kit-v1",
    };
  }
  if (lane === 4) {
    return {
      template: "VISUAL_ASSET",
      mode: "logo",
      titleFa: "چالش امروز · لوگو کوئیز",
      titleEn: "DAILY · LOGO",
      blurbFa: "نشان مینیمال · باشگاه را حدس بزن",
      visualKind: "logo",
      questionCount: 8,
      secondsPerQuestion: 11,
      ruleVersion: "daily-logo-v1",
    };
  }
  if (lane === 5) {
    return {
      template: "VISUAL_ASSET",
      mode: "silhouette",
      titleFa: "چالش امروز · سایه بازیکن",
      titleEn: "DAILY · WHO'S THAT?",
      blurbFa: "سایه مشکی · حدس بزن کیست",
      visualKind: "silhouette",
      questionCount: 8,
      secondsPerQuestion: 12,
      ruleVersion: "daily-silhouette-v1",
    };
  }
  if (lane === 6) {
    return {
      template: "VISUAL_ASSET",
      mode: "stadium",
      titleFa: "چالش امروز · استادیوم",
      titleEn: "DAILY · STADIUM",
      blurbFa: "نمای هوایی مینیمال · استادیوم را حدس بزن",
      visualKind: "stadium",
      questionCount: 8,
      secondsPerQuestion: 12,
      ruleVersion: "daily-stadium-v1",
    };
  }
  if (lane === 7) {
    return mysteryDailyRotation();
  }

  const theme = CLASSIC_THEMES[seed % CLASSIC_THEMES.length]!;
  return {
    template: "CLASSIC_MCQ",
    mode: "classic",
    titleFa: `چالش امروز · ${theme.titleFa}`,
    titleEn: "DAILY · CLASSIC",
    blurbFa: `بسته ویژه ${theme.titleFa} · یک تلاش`,
    categorySlug: theme.slug,
    questionCount: 8,
    secondsPerQuestion: 15,
    ruleVersion: "daily-classic-v1",
  };
}

/** Explicit mystery daily rotation (also used by admin forceMode for smoke). */
export function mysteryDailyRotation(): DailyRotation {
  return {
    // DailyAttempt.template is required; mystery uses its own match hand.
    template: "CLASSIC_MCQ",
    mode: "mystery",
    titleFa: "چالش امروز · من کی‌ام؟",
    titleEn: "DAILY · MYSTERY",
    blurbFa: "۳ معما · سرنخ‌ها را باز کن و بازیکن را حدس بزن",
    questionCount: MYSTERY_PUZZLES_DAILY,
    secondsPerQuestion: 0,
    ruleVersion: MYSTERY_DAILY_RULE,
    playPath: "/prototype/mystery?daily=1",
  };
}

export function tehranDayKey(now = new Date()) {
  return periodKeyFor("daily", now);
}

/** Next Tehran midnight approx for countdown UI. */
export function nextTehranResetIso(now = new Date()) {
  const dayKey = tehranDayKey(now);
  // Approximate: add 24h from parsed day start in Tehran is complex;
  // return ISO of now+ms until local next day boundary using Intl parts.
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(now).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]),
  ) as { hour: string; minute: string; second: string };
  const elapsed =
    Number(parts.hour) * 3600_000 +
    Number(parts.minute) * 60_000 +
    Number(parts.second) * 1000;
  const remain = 24 * 3600_000 - elapsed;
  return new Date(now.getTime() + Math.max(1000, remain)).toISOString();
}

async function loadQuestionsByIds(ids: string[]): Promise<PlayableQuestion[]> {
  const rows = await prisma.question.findMany({
    where: { id: { in: ids } },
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
      categories: {
        select: {
          category: {
            select: { slug: true, titleFa: true, scope: true, sortOrder: true },
          },
        },
        orderBy: { category: { sortOrder: "asc" } },
      },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) throw Object.assign(new Error("بانک سؤال ناقص"), { status: 500 });
    return row;
  });
}

async function dailyRotationNow(dayKey: string): Promise<DailyRotation> {
  const rotation = dailyRotationForDay(dayKey);
  if (rotation.mode !== "higher") return rotation;
  const cfg = await getGameConfig();
  if (cfg.higherLowerEnabled) return rotation;
  const theme = CLASSIC_THEMES[0];
  return {
    template: "CLASSIC_MCQ",
    mode: "classic",
    titleFa: `چالش امروز · ${theme.titleFa}`,
    titleEn: "DAILY · CLASSIC",
    blurbFa: `بسته ویژه ${theme.titleFa} · یک تلاش`,
    categorySlug: theme.slug,
    questionCount: 8,
    secondsPerQuestion: 15,
    ruleVersion: "daily-classic-v1",
  };
}

function dailyDoneError() {
  return Object.assign(new Error("چالش امروز را تمام کردی · فردا برگرد"), {
    status: 409,
    code: "DAILY_DONE",
  });
}

async function loadDailyMatch(userId: string, matchId: string) {
  return prisma.match.findUnique({
    where: { id: matchId },
    include: {
      turns: { where: { seat: 0 }, orderBy: { questionIndex: "asc" } },
      players: { where: { userId, seat: 0 } },
      mysteryHand: true,
    },
  });
}

function canResumeDailyMatch(
  match: Awaited<ReturnType<typeof loadDailyMatch>>,
  rotationMode: string,
) {
  if (!match || match.status !== "PLAYING") return false;
  if (rotationMode === "mystery") return Boolean(match.mysteryHand);
  return match.turns.length > 0;
}

/** A started daily stays one attempt even if its match can no longer be resumed. */
async function closeStuckDailyAttempt(
  userId: string,
  attempt: { id: string; matchId: string | null; score: number; correctCount: number },
) {
  const match = attempt.matchId ? await loadDailyMatch(userId, attempt.matchId) : null;
  if (match?.status === "PLAYING") {
    try {
      if (isMysteryDailyRule(match.ruleVersion) || match.mysteryHand) {
        const { finishOpenMysterySolo } = await import("@/lib/mystery/engine");
        await finishOpenMysterySolo({ matchId: match.id, userId });
      } else {
        const { finishSoloMatch } = await import("@/lib/solo-finish");
        await finishSoloMatch({ userId, matchId: match.id });
      }
    } catch {
      /* Closing the attempt below still blocks a second run. */
    }
  }

  const fresh = await prisma.dailyAttempt.findUnique({ where: { id: attempt.id } });
  if (fresh?.status === "COMPLETED") return fresh;

  const score = match?.players[0]?.score ?? attempt.score ?? 0;
  const correctCount = match
    ? match.turns.filter((turn) => turn.isCorrect).length
    : (attempt.correctCount ?? 0);
  if (attempt.matchId) {
    await completeDailyAttempt({
      userId,
      matchId: attempt.matchId,
      score,
      correctCount,
    });
  }

  const again = await prisma.dailyAttempt.findUnique({ where: { id: attempt.id } });
  if (again?.status === "COMPLETED") return again;
  return prisma.dailyAttempt.update({
    where: { id: attempt.id },
    data: {
      status: "COMPLETED",
      score,
      correctCount,
      completedAt: new Date(),
    },
  });
}

export async function getDailyStatus(userId: string) {
  const dayKey = tehranDayKey();
  const rotation = await dailyRotationNow(dayKey);
  let attempt = await prisma.dailyAttempt.findUnique({
    where: { userId_dayKey: { userId, dayKey } },
  });

  if (attempt?.status === "PLAYING") {
    const match = attempt.matchId ? await loadDailyMatch(userId, attempt.matchId) : null;
    if (!canResumeDailyMatch(match, rotation.mode)) {
      attempt = await closeStuckDailyAttempt(userId, attempt);
    }
  }

  return {
    dayKey,
    resetsAt: nextTehranResetIso(),
    rotation: {
      mode: rotation.mode,
      template: rotation.template,
      titleFa: rotation.titleFa,
      titleEn: rotation.titleEn,
      blurbFa: rotation.blurbFa,
      categorySlug: rotation.categorySlug ?? null,
      questionCount: rotation.questionCount,
      secondsPerQuestion: rotation.secondsPerQuestion,
      playPath: rotation.playPath ?? null,
    },
    attempt: attempt
      ? {
          status: attempt.status,
          matchId: attempt.matchId,
          score: attempt.score,
          correctCount: attempt.correctCount,
          completedAt: attempt.completedAt,
        }
      : null,
    canStart: !attempt || attempt.status === "PLAYING",
    completed: attempt?.status === "COMPLETED",
  };
}

export async function startDailyChallenge(
  userId: string,
  opts?: { forceMode?: "mystery"; resetAttempt?: boolean },
) {
  const dayKey = tehranDayKey();
  let rotation = await dailyRotationNow(dayKey);
  if (opts?.forceMode === "mystery") {
    rotation = mysteryDailyRotation();
  }

  if (opts?.resetAttempt) {
    await prisma.dailyAttempt.deleteMany({ where: { userId, dayKey } });
  }

  const existing = await prisma.dailyAttempt.findUnique({
    where: { userId_dayKey: { userId, dayKey } },
  });

  if (existing?.status === "COMPLETED") {
    throw dailyDoneError();
  }

  if (existing?.status === "PLAYING") {
    const match = existing.matchId ? await loadDailyMatch(userId, existing.matchId) : null;
    if (canResumeDailyMatch(match, rotation.mode) && match) {
      if (rotation.mode === "mystery") {
        return {
          resumed: true as const,
          dayKey,
          rotation,
          matchId: match.id,
          questionCount: match.questionCount,
          secondsPerQuestion: 0,
          nextIndex: 0,
          score: match.players[0]?.score ?? 0,
          questions: [] as ReturnType<typeof toClientQuestion>[],
          playPath: `/prototype/mystery?matchId=${match.id}&daily=1`,
        };
      }
      const playable = await loadQuestionsByIds(match.turns.map((t) => t.questionId));
      const answered = match.turns.filter((t) => t.answeredAt).length;
      return {
        resumed: true as const,
        dayKey,
        rotation,
        matchId: match.id,
        questionCount: match.questionCount,
        secondsPerQuestion: rotation.secondsPerQuestion,
        nextIndex: answered,
        score: match.players[0]?.score ?? 0,
        questions: playable.map((q, index) =>
          toClientQuestion(q, index, { includeSvg: index === 0 }),
        ),
        playPath: null as string | null,
      };
    }
    await closeStuckDailyAttempt(userId, existing);
    throw dailyDoneError();
  }

  if (rotation.mode === "mystery") {
    const started = await startMysterySolo({
      userId,
      ruleVersion: MYSTERY_DAILY_RULE,
      puzzleCount: MYSTERY_PUZZLES_DAILY,
    });
    const attempt = await prisma.dailyAttempt.upsert({
      where: { userId_dayKey: { userId, dayKey } },
      create: {
        userId,
        dayKey,
        template: rotation.template,
        categorySlug: rotation.categorySlug,
        matchId: started.matchId,
        status: "PLAYING",
      },
      update: {
        template: rotation.template,
        categorySlug: rotation.categorySlug,
        matchId: started.matchId,
        status: "PLAYING",
        score: 0,
        correctCount: 0,
        completedAt: null,
      },
    });
    return {
      resumed: false as const,
      dayKey,
      attemptId: attempt.id,
      rotation,
      matchId: started.matchId,
      questionCount: started.puzzleCount,
      secondsPerQuestion: 0,
      nextIndex: 0,
      score: 0,
      questions: [] as ReturnType<typeof toClientQuestion>[],
      playPath: `/prototype/mystery?matchId=${started.matchId}&daily=1`,
    };
  }

  const pool = await findPlayableQuestions({
    market: "IR",
    locale: "fa",
    template: rotation.template,
    categorySlugs: rotation.categorySlug ? [rotation.categorySlug] : undefined,
    visualKind: rotation.visualKind,
    take: poolTakeFor(rotation.questionCount),
  });

  // Fallback: classic without category if themed pool too small
  let usePool = pool;
  if (usePool.length < Math.min(5, rotation.questionCount) && rotation.categorySlug) {
    usePool = await findPlayableQuestions({
      market: "IR",
      locale: "fa",
      template: rotation.template,
      visualKind: rotation.visualKind,
      take: poolTakeFor(rotation.questionCount),
    });
  }

  const minNeeded = Math.min(5, rotation.questionCount);
  if (usePool.length < minNeeded) {
    throw Object.assign(
      new Error(`استخر چالش امروز کافی نیست (${usePool.length}/${minNeeded})`),
      { status: 400 },
    );
  }

  const count = Math.min(rotation.questionCount, usePool.length);
  const picked = pickRandom(usePool, count);

  const match = await prisma.match.create({
    data: {
      kind: "SOLO",
      status: "PLAYING",
      ruleVersion: rotation.ruleVersion,
      questionCount: count,
      players: {
        create: { userId, seat: 0, isBot: false },
      },
      turns: {
        create: picked.map((q, index) => ({
          seat: 0,
          questionIndex: index,
          questionId: q.id,
        })),
      },
    },
  });

  const attempt = await prisma.dailyAttempt.upsert({
    where: { userId_dayKey: { userId, dayKey } },
    create: {
      userId,
      dayKey,
      template: rotation.template,
      categorySlug: rotation.categorySlug,
      matchId: match.id,
      status: "PLAYING",
    },
    update: {
      template: rotation.template,
      categorySlug: rotation.categorySlug,
      matchId: match.id,
      status: "PLAYING",
      score: 0,
      correctCount: 0,
      completedAt: null,
    },
  });

  return {
    resumed: false as const,
    dayKey,
    attemptId: attempt.id,
    rotation,
    matchId: match.id,
    questionCount: count,
    secondsPerQuestion: rotation.secondsPerQuestion,
    nextIndex: 0,
    score: 0,
    questions: picked.map((q, index) =>
      toClientQuestion(q, index, { includeSvg: index === 0 }),
    ),
    playPath: null as string | null,
  };
}

/** Called when a daily match completes — idempotent. */
export async function completeDailyAttempt(opts: {
  userId: string;
  matchId: string;
  score: number;
  correctCount: number;
}) {
  const dayKey = tehranDayKey();
  const attempt = await prisma.dailyAttempt.findUnique({
    where: { userId_dayKey: { userId: opts.userId, dayKey } },
  });
  if (!attempt || attempt.matchId !== opts.matchId) return null;
  if (attempt.status === "COMPLETED") return attempt;

  return prisma.dailyAttempt.update({
    where: { id: attempt.id },
    data: {
      status: "COMPLETED",
      score: opts.score,
      correctCount: opts.correctCount,
      completedAt: new Date(),
    },
  });
}

/**
 * Daily loot is the solo formula plus a flat bonus, paid only after at least
 * one correct answer. Fans stay a ranked-duel reward.
 */
export async function dailyRewardBundle(correctCount: number) {
  if (correctCount <= 0) {
    return { xp: 0, coin: 0, money: 0, fan: 0 };
  }
  const balance = await loadBalanceConfig();
  const base = soloRewards(correctCount, balance);
  return {
    xp: base.xp + 30,
    coin: base.coin + 8,
    money: base.money + 50,
    fan: 0,
  };
}
