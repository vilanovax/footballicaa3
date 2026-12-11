import type { QuestionDifficulty, QuestionTemplate } from "@prisma/client";
import { parseVisionMode, VISION_MODE_META, type VisionMode } from "@/lib/vision";

export type SoloContentMode =
  | "classic"
  | "career"
  | "higher"
  | "missing"
  | "kit"
  | "logo"
  | "silhouette"
  | "stadium"
  | VisionMode;

export const SOLO_MODE_META: Record<
  SoloContentMode,
  {
    titleFa: string;
    titleEn: string;
    ruleVersion: string;
    template: QuestionTemplate;
    defaultSeconds: number;
    questionCount: number;
    minPool: number;
  }
> = {
  classic: {
    titleFa: "سولو کلاسیک",
    titleEn: "CLASSIC",
    ruleVersion: "classic-v1",
    template: "CLASSIC_MCQ",
    defaultSeconds: 15,
    questionCount: 10,
    minPool: 10,
  },
  career: {
    titleFa: "مسیر باشگاهی",
    titleEn: "CAREER",
    ruleVersion: "career-v1",
    template: "CAREER_PATH",
    defaultSeconds: 12,
    questionCount: 8,
    minPool: 5,
  },
  higher: {
    titleFa: "بیشتر یا کمتر",
    titleEn: "HIGHER / LOWER",
    ruleVersion: "higher-v1",
    template: "HIGHER_LOWER",
    defaultSeconds: 0,
    questionCount: 12,
    minPool: 5,
  },
  missing: {
    titleFa: "ترکیب ناقص",
    titleEn: "MISSING XI",
    ruleVersion: "missing-v1",
    template: "MISSING_XI",
    defaultSeconds: 14,
    questionCount: 8,
    minPool: 5,
  },
  kit: {
    titleFa: "کیت کوئیز",
    titleEn: "KIT QUIZ",
    ruleVersion: "kit-v1",
    template: "VISUAL_ASSET",
    defaultSeconds: 12,
    questionCount: 8,
    minPool: 5,
  },
  logo: {
    titleFa: "لوگو کوئیز",
    titleEn: "LOGO QUIZ",
    ruleVersion: "logo-v1",
    template: "VISUAL_ASSET",
    defaultSeconds: 11,
    questionCount: 8,
    minPool: 5,
  },
  silhouette: {
    titleFa: "سایه بازیکن",
    titleEn: "WHO'S THAT?",
    ruleVersion: "silhouette-v1",
    template: "VISUAL_ASSET",
    defaultSeconds: 12,
    questionCount: 8,
    minPool: 5,
  },
  stadium: {
    titleFa: "استادیوم",
    titleEn: "STADIUM",
    ruleVersion: "stadium-v1",
    template: "VISUAL_ASSET",
    defaultSeconds: 12,
    questionCount: 8,
    minPool: 5,
  },
  speed: {
    titleFa: VISION_MODE_META.speed.titleFa,
    titleEn: VISION_MODE_META.speed.titleEn,
    ruleVersion: VISION_MODE_META.speed.ruleVersion,
    template: VISION_MODE_META.speed.template,
    defaultSeconds: VISION_MODE_META.speed.defaultSeconds,
    questionCount: VISION_MODE_META.speed.questionCount,
    minPool: VISION_MODE_META.speed.minPool,
  },
  survival: {
    titleFa: VISION_MODE_META.survival.titleFa,
    titleEn: VISION_MODE_META.survival.titleEn,
    ruleVersion: VISION_MODE_META.survival.ruleVersion,
    template: VISION_MODE_META.survival.template,
    defaultSeconds: VISION_MODE_META.survival.defaultSeconds,
    questionCount: VISION_MODE_META.survival.questionCount,
    minPool: VISION_MODE_META.survival.minPool,
  },
  streak: {
    titleFa: VISION_MODE_META.streak.titleFa,
    titleEn: VISION_MODE_META.streak.titleEn,
    ruleVersion: VISION_MODE_META.streak.ruleVersion,
    template: VISION_MODE_META.streak.template,
    defaultSeconds: VISION_MODE_META.streak.defaultSeconds,
    questionCount: VISION_MODE_META.streak.questionCount,
    minPool: VISION_MODE_META.streak.minPool,
  },
  marathon: {
    titleFa: VISION_MODE_META.marathon.titleFa,
    titleEn: VISION_MODE_META.marathon.titleEn,
    ruleVersion: VISION_MODE_META.marathon.ruleVersion,
    template: VISION_MODE_META.marathon.template,
    defaultSeconds: VISION_MODE_META.marathon.defaultSeconds,
    questionCount: VISION_MODE_META.marathon.questionCount,
    minPool: VISION_MODE_META.marathon.minPool,
  },
  penalty: {
    titleFa: VISION_MODE_META.penalty.titleFa,
    titleEn: VISION_MODE_META.penalty.titleEn,
    ruleVersion: VISION_MODE_META.penalty.ruleVersion,
    template: VISION_MODE_META.penalty.template,
    defaultSeconds: VISION_MODE_META.penalty.defaultSeconds,
    questionCount: VISION_MODE_META.penalty.questionCount,
    minPool: VISION_MODE_META.penalty.minPool,
  },
  practice: {
    titleFa: VISION_MODE_META.practice.titleFa,
    titleEn: VISION_MODE_META.practice.titleEn,
    ruleVersion: VISION_MODE_META.practice.ruleVersion,
    template: VISION_MODE_META.practice.template,
    defaultSeconds: VISION_MODE_META.practice.defaultSeconds,
    questionCount: VISION_MODE_META.practice.questionCount,
    minPool: VISION_MODE_META.practice.minPool,
  },
};

export function parseSoloMode(raw: unknown): SoloContentMode {
  if (raw === "career" || raw === "CAREER_PATH" || raw === "career_path") return "career";
  if (raw === "higher" || raw === "HIGHER_LOWER" || raw === "higher_lower") return "higher";
  if (
    raw === "missing" ||
    raw === "missing_xi" ||
    raw === "MISSING_XI" ||
    raw === "missing-xi"
  ) {
    return "missing";
  }
  if (raw === "kit" || raw === "kit_quiz" || raw === "KIT") {
    return "kit";
  }
  if (raw === "logo" || raw === "logo_quiz" || raw === "LOGO") {
    return "logo";
  }
  if (
    raw === "silhouette" ||
    raw === "whos" ||
    raw === "who" ||
    raw === "whos_that" ||
    raw === "SILHOUETTE"
  ) {
    return "silhouette";
  }
  if (raw === "stadium" || raw === "stadium_view" || raw === "STADIUM") {
    return "stadium";
  }
  const vision = parseVisionMode(raw);
  if (vision) return vision;
  return "classic";
}

export function parseDifficulty(raw: unknown): QuestionDifficulty | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const v = raw.trim().toUpperCase();
  if (v === "EASY" || v === "MEDIUM" || v === "HARD" || v === "EXPERT" || v === "LEGENDARY") {
    return v;
  }
  return undefined;
}

/** Arena timer by difficulty (Modes Roadmap § سختی روی قوانین اجرا). */
export function secondsForDifficulty(
  difficulty: QuestionDifficulty | undefined,
  fallback: number,
): number {
  switch (difficulty) {
    case "EASY":
      return Math.max(fallback, 20);
    case "MEDIUM":
      return fallback;
    case "HARD":
      return Math.min(fallback, 12);
    case "EXPERT":
      return Math.min(fallback, 10);
    case "LEGENDARY":
      return Math.min(fallback, 8);
    default:
      return fallback;
  }
}

export type CareerPayload = {
  clubs: { name: string; years?: string; flag?: string }[];
  hint?: string;
};

export type HigherPayload = {
  statLabelFa: string;
  anchor: { name: string; value: number };
  challenge: { name: string; value: number };
};

export type MissingXiPayload = {
  teamName: string;
  formation?: string;
  blankIndex: number;
  slots: { pos: string; name: string | null }[];
};

export type VisualAssetPayload = {
  kind: "kit" | "logo" | "silhouette" | "stadium";
  season?: string;
  leagueFa?: string;
  hardZoom?: boolean;
  hintFa?: string;
  showHint?: boolean;
  cityFa?: string;
  eraFa?: string;
  showCity?: boolean;
  /** Present when inline; otherwise client lazy-loads via /api/content/visual. */
  svg?: string;
  needsSvg?: boolean;
};

/** @deprecated alias — use VisualAssetPayload */
export type VisualKitPayload = VisualAssetPayload;

export function isVisualAssetPayload(v: unknown): v is VisualAssetPayload {
  if (!v || typeof v !== "object") return false;
  const p = v as VisualAssetPayload;
  const kindOk =
    p.kind === "kit" || p.kind === "logo" || p.kind === "silhouette" || p.kind === "stadium";
  if (!kindOk) return false;
  if (p.needsSvg === true) return true;
  return typeof p.svg === "string" && p.svg.includes("<svg");
}

export const isVisualKitPayload = isVisualAssetPayload;

export function isMissingXiPayload(v: unknown): v is MissingXiPayload {
  if (!v || typeof v !== "object") return false;
  const p = v as MissingXiPayload;
  return (
    typeof p.teamName === "string" &&
    typeof p.blankIndex === "number" &&
    Array.isArray(p.slots) &&
    p.slots.length >= 5
  );
}

export function isCareerPayload(v: unknown): v is CareerPayload {
  if (!v || typeof v !== "object") return false;
  const clubs = (v as CareerPayload).clubs;
  return Array.isArray(clubs) && clubs.length > 0;
}

export const HIGHER_RULE = "higher-v1";

export function isHigherSuddenRule(rule: string | null | undefined) {
  return (rule ?? "").startsWith("higher");
}

/** Admin/editor input → stored question. Correct key is derived from the two values. */
export function compileHigherQuestion(draft: {
  statLabelFa: string;
  anchorName: string;
  anchorValue: number | string;
  challengeName: string;
  challengeValue: number | string;
  prompt?: string;
}):
  | {
      ok: true;
      promptFa: string;
      optionA: string;
      optionB: string;
      optionC: string;
      optionD: string;
      correctKey: "A" | "B";
      payload: HigherPayload;
    }
  | { ok: false; error: string } {
  const statLabelFa = draft.statLabelFa.trim();
  const anchorName = draft.anchorName.trim();
  const challengeName = draft.challengeName.trim();
  const anchorValue = typeof draft.anchorValue === "number" ? draft.anchorValue : Number(draft.anchorValue);
  const challengeValue =
    typeof draft.challengeValue === "number" ? draft.challengeValue : Number(String(draft.challengeValue).trim());
  if (String(draft.anchorValue).trim() === "" || String(draft.challengeValue).trim() === "") {
    return { ok: false, error: "مقدار آمار باید عدد باشد" };
  }
  if (!statLabelFa || !anchorName || !challengeName) {
    return { ok: false, error: "نام دو طرف و عنوان آمار لازم است" };
  }
  if (!Number.isFinite(anchorValue) || !Number.isFinite(challengeValue)) {
    return { ok: false, error: "مقدار آمار باید عدد باشد" };
  }
  if (anchorValue === challengeValue) {
    return { ok: false, error: "آمار دو کارت نباید مساوی باشد" };
  }
  const promptFa =
    (draft.prompt ?? "").trim() ||
    `آیا ${challengeName} نسبت به ${anchorName} ${statLabelFa} بیشتری دارد یا کمتر؟`;
  return {
    ok: true,
    promptFa,
    optionA: "بیشتر",
    optionB: "کمتر",
    optionC: "—",
    optionD: "—",
    correctKey: challengeValue > anchorValue ? "A" : "B",
    payload: {
      statLabelFa,
      anchor: { name: anchorName, value: anchorValue },
      challenge: { name: challengeName, value: challengeValue },
    },
  };
}

export function higherValuesFromPayload(payload: unknown): {
  statLabelFa: string;
  anchorValue: number;
  challengeValue: number;
} | null {
  if (!isHigherPayload(payload)) return null;
  return {
    statLabelFa: payload.statLabelFa,
    anchorValue: payload.anchor.value,
    challengeValue: payload.challenge.value,
  };
}

export function isHigherPayload(v: unknown): v is HigherPayload {
  if (!v || typeof v !== "object") return false;
  const p = v as HigherPayload;
  return (
    typeof p.statLabelFa === "string" &&
    !!p.anchor &&
    typeof p.anchor.name === "string" &&
    typeof p.anchor.value === "number" &&
    !!p.challenge &&
    typeof p.challenge.name === "string" &&
    typeof p.challenge.value === "number"
  );
}
