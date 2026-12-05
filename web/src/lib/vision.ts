import type { QuestionTemplate } from "@prisma/client";

/** Phase 10+ Vision timed modes — session/lives engines on Classic bank. */
export type VisionMode = "speed" | "survival" | "streak";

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
};

export function parseVisionMode(raw: unknown): VisionMode | null {
  if (raw === "speed" || raw === "SPEED" || raw === "speed_run") return "speed";
  if (raw === "survival" || raw === "SURVIVAL" || raw === "survive") return "survival";
  if (raw === "streak" || raw === "STREAK" || raw === "streak_run") return "streak";
  return null;
}

export function isVisionRule(ruleVersion: string | null | undefined): boolean {
  const r = ruleVersion || "";
  return r.startsWith("speed") || r.startsWith("survival") || r.startsWith("streak");
}
