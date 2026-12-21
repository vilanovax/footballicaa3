import { prisma } from "@/lib/db";

/** Shared question-report reasons (player → content team). */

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

const reportQuestionSelect = {
  id: true,
  key: true,
  promptFa: true,
  optionA: true,
  optionB: true,
  optionC: true,
  optionD: true,
  correctKey: true,
  difficulty: true,
  template: true,
  isPublished: true,
  locale: true,
} as const;

export type ListQuestionReportsOpts = {
  status?: string;
  reason?: string;
  questionKey?: string;
  take?: number;
  skip?: number;
};

export async function listQuestionReports(opts: ListQuestionReportsOpts = {}) {
  const statusRaw = (opts.status ?? "OPEN").trim();
  const reasonRaw = (opts.reason ?? "ALL").trim();
  const questionKey = (opts.questionKey ?? "").trim();
  const take = Math.min(100, Math.max(1, Number(opts.take ?? 40) || 40));
  const skip = Math.max(0, Number(opts.skip ?? 0) || 0);

  const where: {
    status?: string;
    reason?: string;
    question?: { key: { contains: string } };
  } = {};

  if (statusRaw !== "ALL" && QUESTION_REPORT_STATUSES.has(statusRaw)) {
    where.status = statusRaw;
  } else if (statusRaw !== "ALL") {
    where.status = "OPEN";
  }

  if (reasonRaw !== "ALL" && QUESTION_REPORT_REASON_IDS.has(reasonRaw)) {
    where.reason = reasonRaw;
  }

  if (questionKey) {
    where.question = { key: { contains: questionKey } };
  }

  const reasonWhere =
    statusRaw !== "ALL" && QUESTION_REPORT_STATUSES.has(statusRaw)
      ? { status: statusRaw }
      : statusRaw === "ALL"
        ? {}
        : { status: "OPEN" };

  const [
    reports,
    matchedCount,
    openCount,
    reviewedCount,
    dismissedCount,
    openWrongCount,
    reasonCounts,
  ] = await Promise.all([
      prisma.questionReport.findMany({
        where,
        orderBy:
          statusRaw === "REVIEWED" || statusRaw === "DISMISSED"
            ? [{ reviewedAt: "desc" }, { createdAt: "desc" }]
            : { createdAt: "desc" },
        skip,
        take,
        include: {
          question: { select: reportQuestionSelect },
          user: {
            select: { id: true, phone: true, displayName: true },
          },
        },
      }),
      prisma.questionReport.count({ where }),
      prisma.questionReport.count({ where: { status: "OPEN" } }),
      prisma.questionReport.count({ where: { status: "REVIEWED" } }),
      prisma.questionReport.count({ where: { status: "DISMISSED" } }),
      prisma.questionReport.count({
        where: { status: "OPEN", reason: "wrong_answer" },
      }),
      prisma.questionReport.groupBy({
        by: ["reason"],
        where: reasonWhere,
        _count: { _all: true },
      }),
    ]);

  return {
    openCount,
    reviewedCount,
    dismissedCount,
    openWrongCount,
    matchedCount,
    skip,
    take,
    reasonCounts: Object.fromEntries(
      reasonCounts.map((r) => [r.reason, r._count._all]),
    ),
    reports,
    reasons: QUESTION_REPORT_REASONS,
    statuses: Array.from(QUESTION_REPORT_STATUSES),
  };
}

export async function patchQuestionReport(opts: {
  id: string;
  status: string;
  unpublish?: boolean;
}) {
  const id = opts.id.trim();
  const status = opts.status.trim();
  const unpublish = opts.unpublish === true;

  if (!id) {
    throw Object.assign(new Error("شناسه گزارش لازم است"), { status: 400 });
  }
  if (!QUESTION_REPORT_STATUSES.has(status)) {
    throw Object.assign(new Error("وضعیت نامعتبر"), { status: 400 });
  }

  const existing = await prisma.questionReport.findUnique({
    where: { id },
    select: { id: true, questionId: true },
  });
  if (!existing) {
    throw Object.assign(new Error("گزارش پیدا نشد"), { status: 404 });
  }

  const [report] = await prisma.$transaction([
    prisma.questionReport.update({
      where: { id },
      data: {
        status,
        reviewedAt: status === "OPEN" ? null : new Date(),
      },
      select: {
        id: true,
        status: true,
        reviewedAt: true,
        reason: true,
        questionId: true,
        note: true,
      },
    }),
    ...(unpublish
      ? [
          prisma.question.update({
            where: { id: existing.questionId },
            data: { isPublished: false },
            select: { id: true, key: true, isPublished: true },
          }),
        ]
      : []),
  ]);

  return { report, unpublished: unpublish };
}
