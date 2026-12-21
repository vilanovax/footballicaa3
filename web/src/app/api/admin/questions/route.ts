import { NextResponse } from "next/server";
import { ContentScope, QuestionDifficulty, QuestionTemplate, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { compileHigherQuestion, isHigherPayload } from "@/lib/modes";

const DIFFS = new Set(Object.keys(QuestionDifficulty));
const KEYS = new Set(["A", "B", "C", "D"]);

function mapQuestion(q: {
  id: string;
  key: string;
  promptFa: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctKey: string;
  isPublished: boolean;
  locale: string;
  difficulty: QuestionDifficulty;
  template: QuestionTemplate;
  payload: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
  categories: { category: { id: string; slug: string; titleFa: string; scope: ContentScope } }[];
}) {
  return {
    id: q.id,
    key: q.key,
    prompt: q.promptFa,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    correctKey: q.correctKey,
    isPublished: q.isPublished,
    locale: q.locale,
    difficulty: q.difficulty,
    template: q.template,
    higher: isHigherPayload(q.payload)
      ? {
          statLabelFa: q.payload.statLabelFa,
          anchorName: q.payload.anchor.name,
          anchorValue: q.payload.anchor.value,
          challengeName: q.payload.challenge.name,
          challengeValue: q.payload.challenge.value,
        }
      : null,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    categories: q.categories.map((c) => ({
      id: c.category.id,
      slug: c.category.slug,
      titleFa: c.category.titleFa,
      scope: c.category.scope,
    })),
  };
}

const includeCats = {
  categories: {
    include: { category: true },
    orderBy: { category: { sortOrder: "asc" as const } },
  },
};

const SORT_FIELDS = new Set([
  "updatedAt",
  "createdAt",
  "key",
  "difficulty",
  "isPublished",
  "prompt",
]);

/** Admin question list with filters + sort + pagination. */
export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const take = Math.min(100, Math.max(1, Number(url.searchParams.get("take") ?? "40")));
    const skip = Math.max(0, Number(url.searchParams.get("skip") ?? "0"));
    const q = (url.searchParams.get("q") ?? "").trim();
    const published = url.searchParams.get("published");
    const locale = url.searchParams.get("locale");
    const difficulty = url.searchParams.get("difficulty");
    const template = url.searchParams.get("template");
    const visual = (url.searchParams.get("visual") ?? "").trim();
    const category = url.searchParams.get("category");
    const sortRaw = (url.searchParams.get("sort") ?? "updatedAt").trim();
    const sort = SORT_FIELDS.has(sortRaw) ? sortRaw : "updatedAt";
    const dir = url.searchParams.get("dir") === "asc" ? "asc" : "desc";

    const where: Prisma.QuestionWhereInput = {};
    if (published === "true") where.isPublished = true;
    if (published === "false") where.isPublished = false;
    if (locale) where.locale = locale;
    if (difficulty && DIFFS.has(difficulty)) {
      where.difficulty = difficulty as QuestionDifficulty;
    }
    if (template && template in QuestionTemplate) {
      where.template = template as QuestionTemplate;
    }
    if (
      visual === "kit" ||
      visual === "logo" ||
      visual === "silhouette" ||
      visual === "stadium"
    ) {
      where.template = "VISUAL_ASSET";
      where.payload = { path: ["kind"], equals: visual };
    }
    if (category) {
      where.categories = { some: { category: { slug: category } } };
    }
    if (q) {
      where.OR = [
        { key: { contains: q, mode: "insensitive" } },
        { promptFa: { contains: q, mode: "insensitive" } },
      ];
    }

    const orderBy: Prisma.QuestionOrderByWithRelationInput =
      sort === "prompt"
        ? { promptFa: dir }
        : sort === "key"
          ? { key: dir }
          : sort === "difficulty"
            ? { difficulty: dir }
            : sort === "isPublished"
              ? { isPublished: dir }
              : sort === "createdAt"
                ? { createdAt: dir }
                : { updatedAt: dir };

    const [total, rows] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where,
        orderBy,
        skip,
        take,
        include: includeCats,
      }),
    ]);

    return NextResponse.json(
      {
        ok: true,
        total,
        take,
        skip,
        sort,
        dir,
        questions: rows.map(mapQuestion),
      },
      { headers: { "Cache-Control": "private, max-age=3" } },
    );
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

/** Create question. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      key?: string;
      prompt?: string;
      optionA?: string;
      optionB?: string;
      optionC?: string;
      optionD?: string;
      correctKey?: string;
      difficulty?: string;
      locale?: string;
      isPublished?: boolean;
      categorySlugs?: string[];
      template?: string;
      statLabelFa?: string;
      anchorName?: string;
      anchorValue?: number | string;
      challengeName?: string;
      challengeValue?: number | string;
    };

    const template =
      body.template === "HIGHER_LOWER" ? QuestionTemplate.HIGHER_LOWER : QuestionTemplate.CLASSIC_MCQ;
    const higher =
      template === QuestionTemplate.HIGHER_LOWER
        ? compileHigherQuestion({
            statLabelFa: body.statLabelFa ?? "",
            anchorName: body.anchorName ?? "",
            anchorValue: body.anchorValue ?? "",
            challengeName: body.challengeName ?? "",
            challengeValue: body.challengeValue ?? "",
            prompt: body.prompt,
          })
        : null;
    if (higher && !higher.ok) {
      return NextResponse.json({ ok: false, error: higher.error }, { status: 400 });
    }

    const key = (body.key ?? "").trim();
    const prompt = higher?.ok ? higher.promptFa : (body.prompt ?? "").trim();
    const optionA = higher?.ok ? higher.optionA : (body.optionA ?? "").trim();
    const optionB = higher?.ok ? higher.optionB : (body.optionB ?? "").trim();
    const optionC = higher?.ok ? higher.optionC : (body.optionC ?? "").trim();
    const optionD = higher?.ok ? higher.optionD : (body.optionD ?? "").trim();
    const correctKey = higher?.ok ? higher.correctKey : (body.correctKey ?? "").toUpperCase();
    const difficulty = (body.difficulty ?? "MEDIUM").toUpperCase();
    const locale = (body.locale ?? "fa").trim().toLowerCase() || "fa";
    const slugs = Array.isArray(body.categorySlugs)
      ? body.categorySlugs.filter((s) => typeof s === "string")
      : [];

    if (!key || !prompt || !optionA || !optionB || !optionC || !optionD) {
      return NextResponse.json({ ok: false, error: "فیلدهای سؤال ناقص است" }, { status: 400 });
    }
    if (!KEYS.has(correctKey)) {
      return NextResponse.json({ ok: false, error: "correctKey نامعتبر" }, { status: 400 });
    }
    if (!DIFFS.has(difficulty)) {
      return NextResponse.json({ ok: false, error: "سختی نامعتبر" }, { status: 400 });
    }

    const cats = slugs.length
      ? await prisma.category.findMany({ where: { slug: { in: slugs } } })
      : [];
    if (slugs.length && cats.length !== slugs.length) {
      return NextResponse.json({ ok: false, error: "دسته نامعتبر" }, { status: 400 });
    }

    const row = await prisma.question.create({
      data: {
        key,
        promptFa: prompt,
        optionA,
        optionB,
        optionC,
        optionD,
        correctKey,
        difficulty: difficulty as QuestionDifficulty,
        template,
        payload: higher?.ok ? higher.payload : undefined,
        locale,
        isPublished: Boolean(body.isPublished),
        categories: {
          create: cats.map((c) => ({ categoryId: c.id })),
        },
      },
      include: includeCats,
    });

    return NextResponse.json({ ok: true, question: mapQuestion(row) });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "key تکراری است" }, { status: 409 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

/** Patch publish or partial fields by id. */
export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      id?: string;
      isPublished?: boolean;
      prompt?: string;
      optionA?: string;
      optionB?: string;
      optionC?: string;
      optionD?: string;
      correctKey?: string;
      difficulty?: string;
      locale?: string;
      categorySlugs?: string[];
      template?: string;
      statLabelFa?: string;
      anchorName?: string;
      anchorValue?: number | string;
      challengeName?: string;
      challengeValue?: number | string;
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }

    const higher =
      body.template === "HIGHER_LOWER"
        ? compileHigherQuestion({
            statLabelFa: body.statLabelFa ?? "",
            anchorName: body.anchorName ?? "",
            anchorValue: body.anchorValue ?? "",
            challengeName: body.challengeName ?? "",
            challengeValue: body.challengeValue ?? "",
            prompt: body.prompt,
          })
        : null;
    if (higher && !higher.ok) {
      return NextResponse.json({ ok: false, error: higher.error }, { status: 400 });
    }

    const data: Prisma.QuestionUpdateInput = {};
    if (body.template === "CLASSIC_MCQ") {
      data.template = QuestionTemplate.CLASSIC_MCQ;
      data.payload = Prisma.DbNull;
    }
    if (higher?.ok) {
      data.template = QuestionTemplate.HIGHER_LOWER;
      data.promptFa = higher.promptFa;
      data.optionA = higher.optionA;
      data.optionB = higher.optionB;
      data.optionC = higher.optionC;
      data.optionD = higher.optionD;
      data.correctKey = higher.correctKey;
      data.payload = higher.payload;
    }
    if (typeof body.isPublished === "boolean") data.isPublished = body.isPublished;
    if (!higher?.ok && typeof body.prompt === "string") data.promptFa = body.prompt.trim();
    if (!higher?.ok && typeof body.optionA === "string") data.optionA = body.optionA.trim();
    if (!higher?.ok && typeof body.optionB === "string") data.optionB = body.optionB.trim();
    if (!higher?.ok && typeof body.optionC === "string") data.optionC = body.optionC.trim();
    if (!higher?.ok && typeof body.optionD === "string") data.optionD = body.optionD.trim();
    if (typeof body.locale === "string") data.locale = body.locale.trim().toLowerCase();
    if (!higher?.ok && typeof body.correctKey === "string") {
      const k = body.correctKey.toUpperCase();
      if (!KEYS.has(k)) {
        return NextResponse.json({ ok: false, error: "correctKey نامعتبر" }, { status: 400 });
      }
      data.correctKey = k;
    }
    if (typeof body.difficulty === "string") {
      const d = body.difficulty.toUpperCase();
      if (!DIFFS.has(d)) {
        return NextResponse.json({ ok: false, error: "سختی نامعتبر" }, { status: 400 });
      }
      data.difficulty = d as QuestionDifficulty;
    }

    if (Array.isArray(body.categorySlugs)) {
      const cats = await prisma.category.findMany({
        where: { slug: { in: body.categorySlugs } },
      });
      await prisma.$transaction([
        prisma.questionCategory.deleteMany({ where: { questionId: body.id } }),
        prisma.questionCategory.createMany({
          data: cats.map((c) => ({ questionId: body.id!, categoryId: c.id })),
        }),
        prisma.question.update({ where: { id: body.id }, data }),
      ]);
    } else {
      await prisma.question.update({ where: { id: body.id }, data });
    }

    const row = await prisma.question.findUniqueOrThrow({
      where: { id: body.id },
      include: includeCats,
    });
    return NextResponse.json({ ok: true, question: mapQuestion(row) });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
