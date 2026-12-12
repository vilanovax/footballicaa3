import {
  ContentScope,
  Prisma,
  QuestionDifficulty,
  QuestionTemplate,
} from "@prisma/client";
import { prisma } from "@/lib/db";

export const CONTENT_IMPORT_VERSION = 2;
export const CONTENT_IMPORT_MAX = 500;

const DIFFS = new Set(Object.keys(QuestionDifficulty));
const TEMPLATES = new Set(Object.keys(QuestionTemplate));
const KEYS = new Set(["A", "B", "C", "D"]);

export type ContentImportCategory = {
  slug: string;
  titleFa: string;
  titleEn?: string | null;
  scope?: "GLOBAL" | "IRAN_ONLY" | string;
  allowedLocales?: string[];
  isActive?: boolean;
  sortOrder?: number;
};

export type ContentImportQuestion = {
  key: string;
  categories: string[];
  template: keyof typeof QuestionTemplate;
  difficulty: keyof typeof QuestionDifficulty;
  locale: string;
  isPublished: boolean;
  prompt: string;
  options: [string, string, string, string];
  correct: "A" | "B" | "C" | "D";
  payload: Prisma.InputJsonValue | null;
};

export type ContentImportPayload = {
  version: number;
  mode: "upsert";
  dryRun?: boolean;
  defaultCategorySlugs?: string[];
  categories?: ContentImportCategory[];
  questions: ContentImportQuestion[];
};

export type ContentImportRowResult = {
  key: string;
  action: "create" | "update" | "skip" | "error";
  message?: string;
};

export type ContentImportReport = {
  ok: boolean;
  dryRun: boolean;
  version: number;
  totals: {
    categoriesUpserted: number;
    created: number;
    updated: number;
    skipped: number;
    errors: number;
    total: number;
  };
  rows: ContentImportRowResult[];
  errorSummary: string[];
};

type RawQuestion = Record<string, unknown>;

function asString(v: unknown, fallback = "") {
  return typeof v === "string" ? v : v == null ? fallback : String(v);
}

function normalizeOptions(raw: RawQuestion): [string, string, string, string] | null {
  if (Array.isArray(raw.options) && raw.options.length === 4) {
    const opts = raw.options.map((o) => asString(o).trim());
    if (opts.every(Boolean)) return opts as [string, string, string, string];
  }
  const a = asString(raw.optionA).trim();
  const b = asString(raw.optionB).trim();
  const c = asString(raw.optionC).trim();
  const d = asString(raw.optionD).trim();
  if (a && b && c && d) return [a, b, c, d];
  return null;
}

function normalizeCorrect(raw: RawQuestion): "A" | "B" | "C" | "D" | null {
  const c = asString(raw.correct ?? raw.correctKey)
    .trim()
    .toUpperCase();
  if (KEYS.has(c)) return c as "A" | "B" | "C" | "D";
  return null;
}

function normalizeCategories(
  raw: RawQuestion,
  defaults: string[],
): string[] {
  const fromArray = Array.isArray(raw.categories)
    ? raw.categories.map((s) => asString(s).trim().toLowerCase()).filter(Boolean)
    : [];
  const fromSlugs = Array.isArray(raw.categorySlugs)
    ? raw.categorySlugs.map((s) => asString(s).trim().toLowerCase()).filter(Boolean)
    : [];
  const merged = Array.from(new Set([...fromArray, ...fromSlugs, ...defaults]));
  return merged;
}

/** Accept v2 pack, flat questions[], or legacy category backup. */
export function parseContentImportInput(body: unknown): {
  payload?: ContentImportPayload;
  error?: string;
} {
  if (!body || typeof body !== "object") {
    return { error: "بدنه باید JSON object باشد" };
  }
  const root = body as Record<string, unknown>;

  // Legacy backup: { version, categories: [{ slug, questions: [...] }] }
  if (Array.isArray(root.categories) && !Array.isArray(root.questions)) {
    const defaults: string[] = [];
    const categories: ContentImportCategory[] = [];
    const questions: ContentImportQuestion[] = [];
    const seen = new Set<string>();

    for (const item of root.categories as RawQuestion[]) {
      const slug = asString(item.slug).trim().toLowerCase();
      const titleFa = asString(item.titleFa).trim();
      if (slug && titleFa) {
        categories.push({
          slug,
          titleFa,
          titleEn: item.titleEn == null ? null : asString(item.titleEn).trim() || null,
          scope: asString(item.scope || "GLOBAL").toUpperCase(),
          allowedLocales: Array.isArray(item.allowedLocales)
            ? (item.allowedLocales as unknown[]).map((l) => asString(l).trim()).filter(Boolean)
            : ["fa"],
          isActive: item.isActive !== false,
          sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 0,
        });
      }
      const qs = Array.isArray(item.questions) ? (item.questions as RawQuestion[]) : [];
      for (const q of qs) {
        const normalized = normalizeOneQuestion(q, slug ? [slug] : defaults);
        if ("error" in normalized) continue;
        if (seen.has(normalized.question.key)) continue;
        seen.add(normalized.question.key);
        questions.push(normalized.question);
      }
    }

    if (!questions.length && !categories.length) {
      return { error: "فایل بک‌آپ خالی است" };
    }
    return {
      payload: {
        version: Number(root.version) || 1,
        mode: "upsert",
        categories,
        questions,
      },
    };
  }

  const questionsRaw = Array.isArray(root.questions)
    ? (root.questions as RawQuestion[])
    : Array.isArray(body)
      ? (body as RawQuestion[])
      : null;

  if (!questionsRaw) {
    return { error: "فیلد questions (آرایه) لازم است" };
  }

  if (questionsRaw.length > CONTENT_IMPORT_MAX) {
    return {
      error: `حداکثر ${CONTENT_IMPORT_MAX} سؤال در هر درخواست (الان ${questionsRaw.length})`,
    };
  }

  const defaultCategorySlugs = Array.isArray(root.defaultCategorySlugs)
    ? (root.defaultCategorySlugs as unknown[])
        .map((s) => asString(s).trim().toLowerCase())
        .filter(Boolean)
    : [];

  const categories: ContentImportCategory[] = [];
  if (Array.isArray(root.categories)) {
    for (const item of root.categories as RawQuestion[]) {
      const slug = asString(item.slug).trim().toLowerCase();
      const titleFa = asString(item.titleFa).trim();
      if (!slug || !titleFa) continue;
      categories.push({
        slug,
        titleFa,
        titleEn: item.titleEn == null ? null : asString(item.titleEn).trim() || null,
        scope: asString(item.scope || "GLOBAL").toUpperCase(),
        allowedLocales: Array.isArray(item.allowedLocales)
          ? (item.allowedLocales as unknown[]).map((l) => asString(l).trim()).filter(Boolean)
          : ["fa"],
        isActive: item.isActive !== false,
        sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 0,
      });
    }
  }

  const questions: ContentImportQuestion[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < questionsRaw.length; i++) {
    const normalized = normalizeOneQuestion(questionsRaw[i]!, defaultCategorySlugs);
    if ("error" in normalized) {
      errors.push(`ردیف ${i + 1}: ${normalized.error}`);
      continue;
    }
    if (seen.has(normalized.question.key)) {
      errors.push(`ردیف ${i + 1}: کلید تکراری ${normalized.question.key}`);
      continue;
    }
    seen.add(normalized.question.key);
    questions.push(normalized.question);
  }

  if (!questions.length) {
    return {
      error: errors.length
        ? `هیچ سؤال معتبری نیست · ${errors.slice(0, 5).join(" · ")}`
        : "آرایه questions خالی است",
    };
  }

  return {
    payload: {
      version: Number(root.version) || CONTENT_IMPORT_VERSION,
      mode: "upsert",
      defaultCategorySlugs,
      categories,
      questions,
      // parse-time note: row-level errors kept for report via validate later
    },
  };
}

function normalizeOneQuestion(
  raw: RawQuestion,
  defaults: string[],
): { question: ContentImportQuestion } | { error: string } {
  const key = asString(raw.key).trim();
  if (!key) return { error: "key خالی" };

  const prompt = asString(raw.prompt ?? raw.promptFa).trim();
  if (!prompt) return { error: `${key}: متن سؤال خالی` };

  const options = normalizeOptions(raw);
  if (!options) return { error: `${key}: چهار گزینه لازم است` };

  const correct = normalizeCorrect(raw);
  if (!correct) return { error: `${key}: correct باید A–D باشد` };

  const difficulty = asString(raw.difficulty || "MEDIUM")
    .trim()
    .toUpperCase();
  if (!DIFFS.has(difficulty)) return { error: `${key}: سختی نامعتبر` };

  const template = asString(raw.template || "CLASSIC_MCQ")
    .trim()
    .toUpperCase();
  if (!TEMPLATES.has(template)) return { error: `${key}: template نامعتبر` };

  const categories = normalizeCategories(raw, defaults);
  if (!categories.length) return { error: `${key}: حداقل یک دسته لازم است` };

  const locale = asString(raw.locale || "fa").trim().toLowerCase() || "fa";
  const isPublished =
    typeof raw.isPublished === "boolean" ? raw.isPublished : false;

  let payload: Prisma.InputJsonValue | null = null;
  if (raw.payload !== undefined && raw.payload !== null) {
    if (typeof raw.payload === "object") {
      payload = raw.payload as Prisma.InputJsonValue;
    } else {
      return { error: `${key}: payload باید object باشد` };
    }
  }

  return {
    question: {
      key,
      categories,
      template: template as keyof typeof QuestionTemplate,
      difficulty: difficulty as keyof typeof QuestionDifficulty,
      locale,
      isPublished,
      prompt,
      options,
      correct,
      payload,
    },
  };
}

export type ContentImportRunOpts = {
  dryRun: boolean;
  /**
   * Content-team API: never publish via import.
   * create → isPublished=false; update → keep existing publish flag (ignore payload).
   */
  forceUnpublished?: boolean;
  /** When false, payload.categories definitions are ignored (must already exist). */
  allowCategoryCreate?: boolean;
};

export async function runContentImport(
  payload: ContentImportPayload,
  opts: ContentImportRunOpts,
): Promise<ContentImportReport> {
  const dryRun = opts.dryRun;
  const forceUnpublished = opts.forceUnpublished === true;
  const allowCategoryCreate = opts.allowCategoryCreate !== false;
  const rows: ContentImportRowResult[] = [];
  const errorSummary: string[] = [];
  let categoriesUpserted = 0;
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;

  // Resolve / create categories first
  const catIdBySlug = new Map<string, string>();
  const existingCats = await prisma.category.findMany({
    select: { id: true, slug: true },
  });
  for (const c of existingCats) catIdBySlug.set(c.slug, c.id);

  for (const cat of payload.categories ?? []) {
    if (!allowCategoryCreate) {
      if (!catIdBySlug.has(cat.slug)) {
        errors += 1;
        const message = `ساخت دسته از Content API مجاز نیست: ${cat.slug}`;
        rows.push({ key: `category:${cat.slug}`, action: "error", message });
        errorSummary.push(message);
      }
      continue;
    }
    const scope =
      cat.scope === "IRAN_ONLY" ? ContentScope.IRAN_ONLY : ContentScope.GLOBAL;
    if (dryRun) {
      if (!catIdBySlug.has(cat.slug)) {
        catIdBySlug.set(cat.slug, `dry:${cat.slug}`);
      }
      categoriesUpserted += 1;
      continue;
    }
    const row = await prisma.category.upsert({
      where: { slug: cat.slug },
      create: {
        slug: cat.slug,
        titleFa: cat.titleFa,
        titleEn: cat.titleEn ?? null,
        scope,
        allowedLocales: cat.allowedLocales?.length ? cat.allowedLocales : ["fa"],
        isActive: cat.isActive !== false,
        sortOrder: cat.sortOrder ?? 0,
      },
      update: {
        titleFa: cat.titleFa,
        titleEn: cat.titleEn ?? null,
        scope,
        allowedLocales: cat.allowedLocales?.length ? cat.allowedLocales : ["fa"],
        isActive: cat.isActive !== false,
        sortOrder: cat.sortOrder ?? 0,
      },
    });
    catIdBySlug.set(row.slug, row.id);
    categoriesUpserted += 1;
  }

  const keys = payload.questions.map((q) => q.key);
  const existingQs = await prisma.question.findMany({
    where: { key: { in: keys } },
    select: { id: true, key: true, isPublished: true },
  });
  const existingByKey = new Map(
    existingQs.map((q) => [q.key, { id: q.id, isPublished: q.isPublished }]),
  );

  for (const q of payload.questions) {
    const missingCats = q.categories.filter((s) => !catIdBySlug.has(s));
    if (missingCats.length) {
      errors += 1;
      const message = `دسته ناشناس: ${missingCats.join(", ")}`;
      rows.push({ key: q.key, action: "error", message });
      errorSummary.push(`${q.key}: ${message}`);
      continue;
    }

    const existing = existingByKey.get(q.key);
    const exists = Boolean(existing);
    const action = exists ? "update" : "create";

    if (dryRun) {
      rows.push({ key: q.key, action });
      if (exists) updated += 1;
      else created += 1;
      continue;
    }

    try {
      const base = {
        promptFa: q.prompt,
        optionA: q.options[0],
        optionB: q.options[1],
        optionC: q.options[2],
        optionD: q.options[3],
        correctKey: q.correct,
        difficulty: QuestionDifficulty[q.difficulty],
        template: QuestionTemplate[q.template],
        payload: q.payload === null ? Prisma.JsonNull : q.payload,
        locale: q.locale,
      };

      const createPublished = forceUnpublished ? false : q.isPublished;
      const updatePublished = forceUnpublished
        ? (existing?.isPublished ?? false)
        : q.isPublished;

      const question = await prisma.question.upsert({
        where: { key: q.key },
        create: { key: q.key, ...base, isPublished: createPublished },
        update: { ...base, isPublished: updatePublished },
      });

      await prisma.$transaction([
        prisma.questionCategory.deleteMany({ where: { questionId: question.id } }),
        prisma.questionCategory.createMany({
          data: q.categories.map((slug) => ({
            questionId: question.id,
            categoryId: catIdBySlug.get(slug)!,
          })),
          skipDuplicates: true,
        }),
      ]);

      rows.push({ key: q.key, action });
      if (exists) updated += 1;
      else created += 1;
      existingByKey.set(q.key, {
        id: question.id,
        isPublished: question.isPublished,
      });
    } catch (e) {
      errors += 1;
      const message = e instanceof Error ? e.message : "خطای ذخیره";
      rows.push({ key: q.key, action: "error", message });
      errorSummary.push(`${q.key}: ${message}`);
    }
  }

  return {
    ok: errors === 0,
    dryRun,
    version: payload.version || CONTENT_IMPORT_VERSION,
    totals: {
      categoriesUpserted,
      created,
      updated,
      skipped,
      errors,
      total: payload.questions.length,
    },
    rows: rows.slice(0, 200),
    errorSummary: errorSummary.slice(0, 40),
  };
}

export function contentImportSchemaHelp() {
  return {
    version: CONTENT_IMPORT_VERSION,
    maxQuestions: CONTENT_IMPORT_MAX,
    mode: "upsert",
    templates: [...TEMPLATES],
    difficulties: [...DIFFS],
    notes: [
      "upsert با key یکتا",
      "پیش‌فرض isPublished=false برای ورود جمعی",
      "چند دسته با categories: string[]",
      "dryRun=true فقط گزارش می‌دهد",
      "فرمت بک‌آپ دسته‌ها (v1) هم پذیرفته می‌شود",
    ],
    sampleShape: {
      version: 2,
      mode: "upsert",
      defaultCategorySlugs: ["iran"],
      questions: [
        {
          key: "sample-classic-1",
          categories: ["iran"],
          template: "CLASSIC_MCQ",
          difficulty: "EASY",
          locale: "fa",
          isPublished: false,
          prompt: "نمونه سؤال؟",
          options: ["الف", "ب", "ج", "د"],
          correct: "A",
          payload: null,
        },
      ],
    },
  };
}
