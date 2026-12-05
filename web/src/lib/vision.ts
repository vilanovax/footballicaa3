import type { QuestionTemplate } from "@prisma/client";

/** Phase 10+ Vision timed modes — session/lives engines on Classic bank. */
export type VisionMode =
  | "speed"
  | "survival"
  | "streak"
  | "marathon"
  | "penalty"
  | "practice";

export type VisionModeMeta = {
  titleFa: string;
  titleEn: string;
  ruleVersion: string;
  template: QuestionTemplate;
  /** Max questions loaded into the match deck. */
  questionCount: number;
  minPool: number;
  /** Per-question timer; 0 = no per-question timeout (session timer only). */
  defaultSeconds: number;
  /** Global session countdown (Speed). */
  sessionSeconds?: number;
  /** Starting lives (Survival=3, Streak=1). */
  lives?: number;
  timerMode: "session" | "question";
  /** Practice: no XP/coin/money/missions. */
  noRewards?: boolean;
};

export const VISION_MODE_META: Record<VisionMode, VisionModeMeta> = {
  speed: {
    titleFa: "سرعت",
    titleEn: "SPEED",
    ruleVersion: "speed-v1",
    template: "CLASSIC_MCQ",
    questionCount: 30,
    minPool: 15,
    defaultSeconds: 0,
    sessionSeconds: 60,
    timerMode: "session",
  },
  survival: {
    titleFa: "بقا",
    titleEn: "SURVIVAL",
    ruleVersion: "survival-v1",
    template: "CLASSIC_MCQ",
    questionCount: 40,
    minPool: 15,
    defaultSeconds: 10,
    lives: 3,
    timerMode: "question",
  },
  streak: {
    titleFa: "استریک",
    titleEn: "STREAK",
    ruleVersion: "streak-v1",
    template: "CLASSIC_MCQ",
    questionCount: 50,
    minPool: 15,
    defaultSeconds: 12,
    lives: 1,
    timerMode: "question",
  },
  marathon: {
    titleFa: "ماراتن",
    titleEn: "MARATHON",
    ruleVersion: "marathon-v1",
    template: "CLASSIC_MCQ",
    questionCount: 90,
    minPool: 10,
    defaultSeconds: 15,
    timerMode: "question",
  },
  penalty: {
    titleFa: "پنالتی",
    titleEn: "PENALTY",
    ruleVersion: "penalty-v1",
    template: "CLASSIC_MCQ",
    questionCount: 5,
    minPool: 5,
    defaultSeconds: 8,
    timerMode: "question",
  },
  practice: {
    titleFa: "تمرین",
    titleEn: "PRACTICE",
    ruleVersion: "practice-v1",
    template: "CLASSIC_MCQ",
    questionCount: 10,
    minPool: 10,
    defaultSeconds: 20,
    timerMode: "question",
    noRewards: true,
  },
};

export function parseVisionMode(raw: unknown): VisionMode | null {
  if (raw === "speed" || raw === "SPEED" || raw === "speed_run") return "speed";
  if (raw === "survival" || raw === "SURVIVAL" || raw === "survive") return "survival";
  if (raw === "streak" || raw === "STREAK" || raw === "streak_run") return "streak";
  if (raw === "marathon" || raw === "MARATHON") return "marathon";
  if (raw === "penalty" || raw === "PENALTY" || raw === "penalties") return "penalty";
  if (raw === "practice" || raw === "PRACTICE" || raw === "train") return "practice";
  return null;
}

/** Competitive / timed vision modes that grant rewards + vision missions. */
export function isVisionRule(ruleVersion: string | null | undefined): boolean {
  const r = ruleVersion || "";
  return (
    r.startsWith("speed") ||
    r.startsWith("survival") ||
    r.startsWith("streak") ||
    r.startsWith("marathon") ||
    r.startsWith("penalty")
  );
}

export function isPracticeRule(ruleVersion: string | null | undefined): boolean {
  return (ruleVersion || "").startsWith("practice");
}
