import { Prisma, QuestionDifficulty, QuestionTemplate } from "@prisma/client";
import { prisma } from "@/lib/db";

const DIFFICULTIES = Object.values(QuestionDifficulty);
const TEMPLATES = Object.values(QuestionTemplate);
const VISUALS = ["kit", "logo", "silhouette", "stadium"] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

type CountBucket = {
  id: string;
  total: number;
  published: number;
  draft: number;
};

type DateSpan = {
  oldestCreatedAt: string | null;
  newestCreatedAt: string | null;
  oldestUpdatedAt: string | null;
  newestUpdatedAt: string | null;
};

export type ContentBankStats = {
  total: number;
  published: number;
  draft: number;
  uncategorized: number;
  multiCategory: number;
  openReports: number;
  questionsWithOpenReports: number;
  createdLast7Days: number;
  createdLast30Days: number;
  updatedLast7Days: number;
  updatedLast30Days: number;
  dates: DateSpan;
  byDifficulty: CountBucket[];
  byTemplate: CountBucket[];
  byLocale: CountBucket[];
  byVisual: CountBucket[];
};

export type ContentCategoryStats = {
  slug: string;
  titleFa: string;
  titleEn: string | null;
  kind: string;
  scope: string;
  isActive: boolean;
  sortOrder: number;
  allowedLocales: string[];
  categoryCreatedAt: string;
  total: number;
  published: number;
  draft: number;
  openReports: number;
  createdLast7Days: number;
  createdLast30Days: number;
  updatedLast7Days: number;
  updatedLast30Days: number;
  dates: DateSpan;
  byDifficulty: CountBucket[];
  byTemplate: CountBucket[];
  byLocale: CountBucket[];
};

type QuestionRow = {
  id: string;
  isPublished: boolean;
  difficulty: QuestionDifficulty;
  template: QuestionTemplate;
  locale: string;
  payload: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
  categoryIds: string[];
  openReports: number;
};

function iso(date: Date | null | undefined): string | null {
  return date ? date.toISOString() : null;
}

function emptySpan(): {
  oldestCreatedAt: Date | null;
  newestCreatedAt: Date | null;
  oldestUpdatedAt: Date | null;
  newestUpdatedAt: Date | null;
} {
  return {
    oldestCreatedAt: null,
    newestCreatedAt: null,
    oldestUpdatedAt: null,
    newestUpdatedAt: null,
  };
}

function touchSpan(
  span: ReturnType<typeof emptySpan>,
  createdAt: Date,
  updatedAt: Date,
) {
  if (!span.oldestCreatedAt || createdAt < span.oldestCreatedAt) span.oldestCreatedAt = createdAt;
  if (!span.newestCreatedAt || createdAt > span.newestCreatedAt) span.newestCreatedAt = createdAt;
  if (!span.oldestUpdatedAt || updatedAt < span.oldestUpdatedAt) span.oldestUpdatedAt = updatedAt;
  if (!span.newestUpdatedAt || updatedAt > span.newestUpdatedAt) span.newestUpdatedAt = updatedAt;
}

function serializeSpan(span: ReturnType<typeof emptySpan>): DateSpan {
  return {
    oldestCreatedAt: iso(span.oldestCreatedAt),
    newestCreatedAt: iso(span.newestCreatedAt),
    oldestUpdatedAt: iso(span.oldestUpdatedAt),
    newestUpdatedAt: iso(span.newestUpdatedAt),
  };
}

function emptyBuckets(ids: readonly string[]): Map<string, CountBucket> {
  return new Map(ids.map((id) => [id, { id, total: 0, published: 0, draft: 0 }]));
}

function bump(map: Map<string, CountBucket>, id: string, published: boolean) {
  const row = map.get(id) ?? { id, total: 0, published: 0, draft: 0 };
  row.total += 1;
  if (published) row.published += 1;
  else row.draft += 1;
  map.set(id, row);
}

function visualKind(payload: Prisma.JsonValue | null): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const kind = (payload as { kind?: unknown }).kind;
  return typeof kind === "string" ? kind : null;
}

function withinDays(date: Date, now: Date, days: number) {
  return now.getTime() - date.getTime() <= days * DAY_MS;
}

/** Bank and per-category inventory for the content-team API. */
export async function getContentBankStats(opts?: {
  category?: string;
  activeOnly?: boolean;
}): Promise<{
  generatedAt: string;
  note: string;
  bank: ContentBankStats;
  categories: ContentCategoryStats[];
}> {
  const categorySlug = (opts?.category ?? "").trim().toLowerCase();
  const now = new Date();

  const [categories, questions, openReportRows] = await Promise.all([
    prisma.category.findMany({
      where: {
        ...(opts?.activeOnly ? { isActive: true } : {}),
        ...(categorySlug ? { slug: categorySlug } : {}),
      },
      orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
    }),
    prisma.question.findMany({
      select: {
        id: true,
        isPublished: true,
        difficulty: true,
        template: true,
        locale: true,
        payload: true,
        createdAt: true,
        updatedAt: true,
        categories: { select: { categoryId: true } },
      },
    }),
    prisma.questionReport.groupBy({
      by: ["questionId"],
      where: { status: "OPEN" },
      _count: { _all: true },
    }),
  ]);

  if (categorySlug && categories.length === 0) {
    throw Object.assign(new Error("دسته پیدا نشد"), { status: 404 });
  }

  const openByQuestion = new Map(
    openReportRows.map((row) => [row.questionId, row._count._all]),
  );

  const rows: QuestionRow[] = questions.map((q) => ({
    id: q.id,
    isPublished: q.isPublished,
    difficulty: q.difficulty,
    template: q.template,
    locale: q.locale,
    payload: q.payload,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    categoryIds: q.categories.map((c) => c.categoryId),
    openReports: openByQuestion.get(q.id) ?? 0,
  }));

  const bankDiff = emptyBuckets(DIFFICULTIES);
  const bankTpl = emptyBuckets(TEMPLATES);
  const bankLocale = new Map<string, CountBucket>();
  const bankVisual = emptyBuckets(VISUALS);
  const bankSpan = emptySpan();
  let published = 0;
  let uncategorized = 0;
  let multiCategory = 0;
  let questionsWithOpenReports = 0;
  let createdLast7Days = 0;
  let createdLast30Days = 0;
  let updatedLast7Days = 0;
  let updatedLast30Days = 0;
  let openReports = 0;

  const byCategory = new Map<
    string,
    {
      total: number;
      published: number;
      openReports: number;
      createdLast7Days: number;
      createdLast30Days: number;
      updatedLast7Days: number;
      updatedLast30Days: number;
      span: ReturnType<typeof emptySpan>;
      difficulty: Map<string, CountBucket>;
      template: Map<string, CountBucket>;
      locale: Map<string, CountBucket>;
    }
  >();

  for (const category of categories) {
    byCategory.set(category.id, {
      total: 0,
      published: 0,
      openReports: 0,
      createdLast7Days: 0,
      createdLast30Days: 0,
      updatedLast7Days: 0,
      updatedLast30Days: 0,
      span: emptySpan(),
      difficulty: emptyBuckets(DIFFICULTIES),
      template: emptyBuckets(TEMPLATES),
      locale: new Map(),
    });
  }

  for (const row of rows) {
    if (row.isPublished) published += 1;
    if (row.categoryIds.length === 0) uncategorized += 1;
    if (row.categoryIds.length > 1) multiCategory += 1;
    if (row.openReports > 0) {
      questionsWithOpenReports += 1;
      openReports += row.openReports;
    }
    if (withinDays(row.createdAt, now, 7)) createdLast7Days += 1;
    if (withinDays(row.createdAt, now, 30)) createdLast30Days += 1;
    if (withinDays(row.updatedAt, now, 7)) updatedLast7Days += 1;
    if (withinDays(row.updatedAt, now, 30)) updatedLast30Days += 1;
    touchSpan(bankSpan, row.createdAt, row.updatedAt);
    bump(bankDiff, row.difficulty, row.isPublished);
    bump(bankTpl, row.template, row.isPublished);
    bump(bankLocale, row.locale, row.isPublished);
    if (row.template === "VISUAL_ASSET") {
      const kind = visualKind(row.payload);
      if (kind && bankVisual.has(kind)) bump(bankVisual, kind, row.isPublished);
    }

    for (const categoryId of row.categoryIds) {
      const bucket = byCategory.get(categoryId);
      if (!bucket) continue;
      bucket.total += 1;
      if (row.isPublished) bucket.published += 1;
      bucket.openReports += row.openReports;
      if (withinDays(row.createdAt, now, 7)) bucket.createdLast7Days += 1;
      if (withinDays(row.createdAt, now, 30)) bucket.createdLast30Days += 1;
      if (withinDays(row.updatedAt, now, 7)) bucket.updatedLast7Days += 1;
      if (withinDays(row.updatedAt, now, 30)) bucket.updatedLast30Days += 1;
      touchSpan(bucket.span, row.createdAt, row.updatedAt);
      bump(bucket.difficulty, row.difficulty, row.isPublished);
      bump(bucket.template, row.template, row.isPublished);
      bump(bucket.locale, row.locale, row.isPublished);
    }
  }

  return {
    generatedAt: now.toISOString(),
    note: "یک سؤال می‌تواند در چند دسته باشد؛ جمع تعداد دسته‌ها با کل بانک یکی نیست.",
    bank: {
      total: rows.length,
      published,
      draft: rows.length - published,
      uncategorized,
      multiCategory,
      openReports,
      questionsWithOpenReports,
      createdLast7Days,
      createdLast30Days,
      updatedLast7Days,
      updatedLast30Days,
      dates: serializeSpan(bankSpan),
      byDifficulty: DIFFICULTIES.map((id) => bankDiff.get(id)!),
      byTemplate: TEMPLATES.map((id) => bankTpl.get(id)!),
      byLocale: [...bankLocale.values()].sort((a, b) => a.id.localeCompare(b.id)),
      byVisual: VISUALS.map((id) => bankVisual.get(id)!),
    },
    categories: categories.map((category) => {
      const bucket = byCategory.get(category.id)!;
      return {
        slug: category.slug,
        titleFa: category.titleFa,
        titleEn: category.titleEn,
        kind: category.kind,
        scope: category.scope,
        isActive: category.isActive,
        sortOrder: category.sortOrder,
        allowedLocales: category.allowedLocales,
        categoryCreatedAt: category.createdAt.toISOString(),
        total: bucket.total,
        published: bucket.published,
        draft: bucket.total - bucket.published,
        openReports: bucket.openReports,
        createdLast7Days: bucket.createdLast7Days,
        createdLast30Days: bucket.createdLast30Days,
        updatedLast7Days: bucket.updatedLast7Days,
        updatedLast30Days: bucket.updatedLast30Days,
        dates: serializeSpan(bucket.span),
        byDifficulty: DIFFICULTIES.map((id) => bucket.difficulty.get(id)!),
        byTemplate: TEMPLATES.map((id) => bucket.template.get(id)!),
        byLocale: [...bucket.locale.values()].sort((a, b) => a.id.localeCompare(b.id)),
      };
    }),
  };
}
