/**
 * Play-first demo helpers — server only.
 * Product constants live in onboarding-constants.ts (Phase 0 lock).
 */

import { QuestionDifficulty } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  findPlayableQuestions,
  pickRandom,
  toClientQuestion,
  type PlayableQuestion,
} from "@/lib/content";
import {
  DEMO_QUESTION_COUNT,
  WELCOME_REWARD,
} from "@/lib/onboarding-constants";
import { recordProductEvent } from "@/lib/product-events";

export {
  DEMO_QUESTION_COUNT,
  DEMO_STORAGE_KEY,
  DEMO_TTL_MS,
  ONBOARDING_FUNNEL_EVENTS,
  ONBOARDING_VERSION,
  WELCOME_REWARD,
} from "@/lib/onboarding-constants";


/** Hardcoded fallback if the content bank cannot fill a 3-question demo. */
export const FALLBACK_DEMO_QUESTIONS: Array<{
  id: string;
  promptFa: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctKey: "A" | "B" | "C" | "D";
  difficulty: QuestionDifficulty;
}> = [
  {
    id: "fallback-demo-1",
    promptFa: "کدام کشور قهرمان جام جهانی ۲۰۲۲ شد؟",
    optionA: "برزیل",
    optionB: "فرانسه",
    optionC: "آرژانتین",
    optionD: "آلمان",
    correctKey: "C",
    difficulty: "EASY",
  },
  {
    id: "fallback-demo-2",
    promptFa: "لیونل مسی بیشتر دوران باشگاهی‌اش را با کدام تیم گذراند؟",
    optionA: "رئال مادرید",
    optionB: "بارسلونا",
    optionC: "منچستر یونایتد",
    optionD: "یوونتوس",
    correctKey: "B",
    difficulty: "EASY",
  },
  {
    id: "fallback-demo-3",
    promptFa: "کدام باشگاه بیشترین قهرمانی لیگ قهرمانان اروپا را دارد؟",
    optionA: "بایرن مونیخ",
    optionB: "لیورپول",
    optionC: "میلان",
    optionD: "رئال مادرید",
    correctKey: "D",
    difficulty: "MEDIUM",
  },
];

function fallbackAsPlayable(row: (typeof FALLBACK_DEMO_QUESTIONS)[number]): PlayableQuestion {
  return {
    id: row.id,
    key: row.id,
    promptFa: row.promptFa,
    optionA: row.optionA,
    optionB: row.optionB,
    optionC: row.optionC,
    optionD: row.optionD,
    difficulty: row.difficulty,
    template: "CLASSIC_MCQ",
    payload: null,
    correctKey: row.correctKey,
    categories: [],
  };
}

/** Prefer 2 easy + 1 medium CLASSIC_MCQ from IR/fa bank; fall back to curated set. */
export async function pickDemoQuestions(): Promise<PlayableQuestion[]> {
  const easy = await findPlayableQuestions({
    market: "IR",
    locale: "fa",
    difficulty: "EASY",
    template: "CLASSIC_MCQ",
    take: 40,
  });
  const medium = await findPlayableQuestions({
    market: "IR",
    locale: "fa",
    difficulty: "MEDIUM",
    template: "CLASSIC_MCQ",
    take: 40,
  });

  const picked: PlayableQuestion[] = [];
  picked.push(...pickRandom(easy, Math.min(2, easy.length)));

  const mediumPool = medium.filter((q) => !picked.some((p) => p.id === q.id));
  if (mediumPool.length > 0) {
    picked.push(...pickRandom(mediumPool, 1));
  }

  if (picked.length < DEMO_QUESTION_COUNT) {
    const any = await findPlayableQuestions({
      market: "IR",
      locale: "fa",
      template: "CLASSIC_MCQ",
      take: 60,
    });
    const rest = any.filter((q) => !picked.some((p) => p.id === q.id));
    picked.push(...pickRandom(rest, DEMO_QUESTION_COUNT - picked.length));
  }

  if (picked.length >= DEMO_QUESTION_COUNT) {
    return picked.slice(0, DEMO_QUESTION_COUNT);
  }

  return FALLBACK_DEMO_QUESTIONS.map(fallbackAsPlayable).slice(0, DEMO_QUESTION_COUNT);
}

export function toDemoClientQuestions(rows: PlayableQuestion[]) {
  return rows.map((q, index) => toClientQuestion(q, index));
}

export async function resolveCorrectKey(questionId: string): Promise<string | null> {
  const fallback = FALLBACK_DEMO_QUESTIONS.find((q) => q.id === questionId);
  if (fallback) return fallback.correctKey;

  const row = await prisma.question.findUnique({
    where: { id: questionId },
    select: { correctKey: true },
  });
  return row?.correctKey ?? null;
}

/** Mark first official match once; fires funnel event. Safe to call often. */
export async function markFirstOfficialMatch(opts: {
  userId: string;
  matchKind?: string;
}): Promise<boolean> {
  try {
    const updated = await prisma.user.updateMany({
      where: { id: opts.userId, firstOfficialMatchAt: null },
      data: { firstOfficialMatchAt: new Date() },
    });
    if (updated.count === 0) return false;
    await recordProductEvent({
      name: "first_official_match",
      userId: opts.userId,
      props: {
        source: "game",
        ...(opts.matchKind ? { matchKind: opts.matchKind.slice(0, 80) } : {}),
      },
    });
    return true;
  } catch (err) {
    console.error("first-official-match", err);
    return false;
  }
}

export async function claimWelcomeReward(opts: {
  userId: string;
  demoId: string;
}): Promise<{
  claimed: boolean;
  alreadyClaimed: boolean;
  reward: typeof WELCOME_REWARD | null;
  demoScore: number | null;
}> {
  const demo = await prisma.onboardingDemo.findUnique({ where: { id: opts.demoId } });
  if (!demo || demo.status !== "COMPLETED") {
    return { claimed: false, alreadyClaimed: false, reward: null, demoScore: null };
  }
  if (demo.expiresAt.getTime() < Date.now()) {
    return { claimed: false, alreadyClaimed: false, reward: null, demoScore: null };
  }

  const user = await prisma.user.findUnique({
    where: { id: opts.userId },
    select: { id: true, welcomeRewardClaimedAt: true, xp: true, money: true, coin: true },
  });
  if (!user) {
    return { claimed: false, alreadyClaimed: false, reward: null, demoScore: null };
  }

  if (user.welcomeRewardClaimedAt) {
    return {
      claimed: false,
      alreadyClaimed: true,
      reward: null,
      demoScore: demo.correctCount,
    };
  }

  if (demo.claimedUserId && demo.claimedUserId !== opts.userId) {
    return { claimed: false, alreadyClaimed: false, reward: null, demoScore: demo.correctCount };
  }

  const now = new Date();
  const userData: {
    xp: { increment: number };
    money: { increment: number };
    coin?: { increment: number };
    welcomeRewardClaimedAt: Date;
    demoCompletedAt: Date;
    demoScore: number;
  } = {
    xp: { increment: WELCOME_REWARD.xp },
    money: { increment: WELCOME_REWARD.money },
    welcomeRewardClaimedAt: now,
    demoCompletedAt: demo.completedAt ?? now,
    demoScore: demo.correctCount,
  };
  if (WELCOME_REWARD.coin > 0) {
    userData.coin = { increment: WELCOME_REWARD.coin };
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: opts.userId },
      data: userData,
    }),
    prisma.onboardingDemo.update({
      where: { id: demo.id },
      data: {
        status: "CLAIMED",
        claimedUserId: opts.userId,
        claimedAt: now,
      },
    }),
  ]);

  await recordProductEvent({
    name: "welcome_reward_claimed",
    userId: opts.userId,
    props: {
      demoId: demo.id.slice(0, 80),
      score: demo.correctCount,
      rewardXp: WELCOME_REWARD.xp,
      rewardMoney: WELCOME_REWARD.money,
    },
  });

  return {
    claimed: true,
    alreadyClaimed: false,
    reward: WELCOME_REWARD,
    demoScore: demo.correctCount,
  };
}
