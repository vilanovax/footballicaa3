import { Prisma, QuestionDifficulty, QuestionTemplate } from "@prisma/client";
import { prisma } from "@/lib/db";

const KEYS = new Set(["A", "B", "C", "D"]);
const DIFFS = new Set(Object.keys(QuestionDifficulty));

const questionSelect = {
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
  payload: true,
  isPublished: true,
  locale: true,
  categories: {
    select: { category: { select: { slug: true } } },
    orderBy: { category: { sortOrder: "asc" as const } },
  },
} as const;

export type ContentQuestionFix = {
  key?: unknown;
  prompt?: unknown;
  options?: unknown;
  optionA?: unknown;
  optionB?: unknown;
  optionC?: unknown;
  optionD?: unknown;
  correct?: unknown;
  correctKey?: unknown;
  difficulty?: unknown;
  locale?: unknown;
  isPublished?: unknown;
  categories?: unknown;
  payload?: unknown;
};

function asTrimmed(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readOptions(input: ContentQuestionFix): [string, string, string, string] | null {
  if (Array.isArray(input.options)) {
    if (input.options.length !== 4) return null;
    const opts = input.options.map((item) => asTrimmed(item));
    if (opts.some((item) => !item)) return null;
    return opts as [string, string, string, string];
  }
  const a = asTrimmed(input.optionA);
  const b = asTrimmed(input.optionB);
  const c = asTrimmed(input.optionC);
  const d = asTrimmed(input.optionD);
  if (!a && !b && !c && !d) return null;
  if (!a || !b || !c || !d) {
    throw Object.assign(new Error("هر چهار گزینه لازم است"), { status: 400 });
  }
  return [a, b, c, d];
}

export function mapContentQuestion(q: {
  id: string;
  key: string;
  promptFa: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctKey: string;
  difficulty: QuestionDifficulty;
  template: QuestionTemplate;
  payload: Prisma.JsonValue | null;
  isPublished: boolean;
  locale: string;
  categories: { category: { slug: string } }[];
}) {
  return {
    id: q.id,
    key: q.key,
    prompt: q.promptFa,
    options: [q.optionA, q.optionB, q.optionC, q.optionD],
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    correct: q.correctKey,
    correctKey: q.correctKey,
    difficulty: q.difficulty,
    template: q.template,
    payload: q.payload,
    isPublished: q.isPublished,
    locale: q.locale,
    categories: q.categories.map((c) => c.category.slug),
  };
}

export async function getContentQuestionByKey(keyRaw: string) {
  const key = keyRaw.trim();
  if (!key) {
    throw Object.assign(new Error("key لازم است"), { status: 400 });
  }
  const row = await prisma.question.findUnique({
    where: { key },
    select: questionSelect,
  });
  if (!row) {
    throw Object.assign(new Error("سؤال پیدا نشد"), { status: 404 });
  }
  return mapContentQuestion(row);
}

/** Content-team fix for a reported/wrong question. Publish flag stays unless explicitly sent. */
export async function patchContentQuestion(input: ContentQuestionFix) {
  const key = asTrimmed(input.key);
  if (!key) {
    throw Object.assign(new Error("key لازم است"), { status: 400 });
  }

  const existing = await prisma.question.findUnique({
    where: { key },
    select: { id: true, template: true },
  });
  if (!existing) {
    throw Object.assign(new Error("سؤال پیدا نشد"), { status: 404 });
  }

  const data: Prisma.QuestionUpdateInput = {};
  const prompt = asTrimmed(input.prompt);
  if (prompt) data.promptFa = prompt;

  const options = readOptions(input);
  if (options) {
    data.optionA = options[0];
    data.optionB = options[1];
    data.optionC = options[2];
    data.optionD = options[3];
  }

  const correctRaw = asTrimmed(input.correctKey) ?? asTrimmed(input.correct);
  if (correctRaw) {
    const correct = correctRaw.toUpperCase();
    if (!KEYS.has(correct)) {
      throw Object.assign(new Error("correct باید A تا D باشد"), { status: 400 });
    }
    data.correctKey = correct;
  }

  const difficultyRaw = asTrimmed(input.difficulty);
  if (difficultyRaw) {
    const difficulty = difficultyRaw.toUpperCase();
    if (!DIFFS.has(difficulty)) {
      throw Object.assign(new Error("سختی نامعتبر"), { status: 400 });
    }
    data.difficulty = difficulty as QuestionDifficulty;
  }

  const locale = asTrimmed(input.locale);
  if (locale) data.locale = locale.toLowerCase();

  if (typeof input.isPublished === "boolean") {
    data.isPublished = input.isPublished;
  }

  if (input.payload !== undefined) {
    if (input.payload === null) data.payload = Prisma.DbNull;
    else if (typeof input.payload === "object") {
      data.payload = input.payload as Prisma.InputJsonValue;
    } else {
      throw Object.assign(new Error("payload باید object باشد"), { status: 400 });
    }
  }

  const categorySlugs = Array.isArray(input.categories)
    ? input.categories
        .map((slug) => (typeof slug === "string" ? slug.trim().toLowerCase() : ""))
        .filter(Boolean)
    : null;

  if (categorySlugs) {
    if (!categorySlugs.length) {
      throw Object.assign(new Error("حداقل یک دسته لازم است"), { status: 400 });
    }
    const cats = await prisma.category.findMany({
      where: { slug: { in: categorySlugs } },
      select: { id: true, slug: true },
    });
    if (cats.length !== categorySlugs.length) {
      throw Object.assign(new Error("دسته نامعتبر"), { status: 400 });
    }
    await prisma.$transaction([
      prisma.questionCategory.deleteMany({ where: { questionId: existing.id } }),
      prisma.questionCategory.createMany({
        data: cats.map((c) => ({ questionId: existing.id, categoryId: c.id })),
      }),
      prisma.question.update({ where: { id: existing.id }, data }),
    ]);
  } else if (Object.keys(data).length) {
    await prisma.question.update({ where: { id: existing.id }, data });
  } else {
    throw Object.assign(new Error("فیلدی برای اصلاح ارسال نشده"), { status: 400 });
  }

  return getContentQuestionByKey(key);
}
