/** Shared question-report reasons — safe for client and server. */

export const QUESTION_REPORT_REASONS = [
  {
    id: "wrong_answer",
    labelFa: "پاسخ اشتباه است",
    shortFa: "پاسخ اشتباه",
    group: "accuracy" as const,
  },
  {
    id: "typo",
    labelFa: "غلط املایی / نگارشی",
    shortFa: "غلط املا",
    group: "accuracy" as const,
  },
  {
    id: "outdated",
    labelFa: "اطلاعات قدیمی / تغییر کرده",
    shortFa: "قدیمی",
    group: "accuracy" as const,
  },
  {
    id: "unclear",
    labelFa: "سؤال مبهم است",
    shortFa: "مبهم",
    group: "quality" as const,
  },
  {
    id: "offensive",
    labelFa: "محتوای نامناسب",
    shortFa: "نامناسب",
    group: "quality" as const,
  },
  {
    id: "duplicate",
    labelFa: "سؤال تکراری",
    shortFa: "تکراری",
    group: "quality" as const,
  },
  {
    id: "other",
    labelFa: "سایر",
    shortFa: "سایر",
    group: "quality" as const,
  },
] as const;

export type QuestionReportReasonId = (typeof QUESTION_REPORT_REASONS)[number]["id"];

export const QUESTION_REPORT_REASON_IDS = new Set<string>(
  QUESTION_REPORT_REASONS.map((r) => r.id),
);

export const QUESTION_REPORT_REASON_FA: Record<string, string> = Object.fromEntries(
  QUESTION_REPORT_REASONS.map((r) => [r.id, r.labelFa]),
);

export const QUESTION_REPORT_STATUS_FA: Record<string, string> = {
  OPEN: "باز",
  REVIEWED: "بررسی‌شده",
  DISMISSED: "رد شده",
};

export const QUESTION_REPORT_STATUSES = new Set(["OPEN", "REVIEWED", "DISMISSED"]);
