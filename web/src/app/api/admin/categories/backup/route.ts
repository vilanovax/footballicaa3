import { NextResponse } from "next/server";
import { ContentScope, QuestionDifficulty } from "@prisma/client";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";

const DIFFS = new Set(Object.keys(QuestionDifficulty));
const KEYS = new Set(["A", "B", "C", "D"]);

export type CategoryBackupQuestion = {
  key: string;
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctKey: string;
  difficulty: string;
  locale: string;
  isPublished: boolean;
  categorySlugs: string[];
};

export type CategoryBackupItem = {
  slug: string;
  titleFa: string;
  titleEn: string | null;
  scope: string;
  allowedLocales: string[];
  isActive: boolean;
  sortOrder: number;
  questions: CategoryBackupQuestion[];
};

export type CategoryBackupPayload = {
  version: 1;
  exportedAt: string;
  categories: CategoryBackupItem[];
};

/** Export categories (+ linked questions) as JSON backup. */
export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const slug = (url.searchParams.get("slug") ?? "").trim().toLowerCase();

    const categories = await prisma.category.findMany({
      where: slug ? { slug } : undefined,
      orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
      include: {
        questions: {
          include: {
            question: {
              include: {
                categories: { include: { category: { select: { slug: true } } } },
              },
            },
          },
        },
      },
    });

    if (slug && categories.length === 0) {
      return NextResponse.json({ ok: false, error: "دسته پیدا نشد" }, { status: 404 });
    }

    const payload: CategoryBackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: categories.map((c) => ({
        slug: c.slug,
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: c.scope,
        allowedLocales: c.allowedLocales,
        isActive: c.isActive,
        sortOrder: c.sortOrder,
        questions: c.questions.map(({ question: q }) => ({
          key: q.key,
          prompt: q.promptFa,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          correctKey: q.correctKey,
          difficulty: q.difficulty,
          locale: q.locale,
          isPublished: q.isPublished,
          categorySlugs: q.categories.map((link) => link.category.slug),
        })),
      })),
    };

    const filename = slug
      ? `footballica-category-${slug}-${Date.now()}.json`
      : `footballica-categories-backup-${Date.now()}.json`;

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

/** Restore/import categories + questions from backup JSON (upsert by slug/key). */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as Partial<CategoryBackupPayload> & {
      ok?: boolean;
      categories?: CategoryBackupItem[];
    };

    const items = Array.isArray(body.categories) ? body.categories : [];
    if (!items.length) {
      return NextResponse.json({ ok: false, error: "فایل بک‌آپ خالی است" }, { status: 400 });
    }

    let categoriesUpserted = 0;
    let questionsUpserted = 0;
    const errors: string[] = [];

    for (const item of items) {
      const slug = String(item.slug ?? "")
        .trim()
        .toLowerCase();
      const titleFa = String(item.titleFa ?? "").trim();
      if (!slug || !titleFa) {
        errors.push("دسته بدون slug/title رد شد");
        continue;
      }

      const scope =
        item.scope === "IRAN_ONLY" ? ContentScope.IRAN_ONLY : ContentScope.GLOBAL;
      const allowedLocales =
        Array.isArray(item.allowedLocales) && item.allowedLocales.length
          ? item.allowedLocales.map((l) => String(l).trim()).filter(Boolean)
          : ["fa"];

      await prisma.category.upsert({
        where: { slug },
        create: {
          slug,
          titleFa,
          titleEn: item.titleEn?.trim() || null,
          scope,
          allowedLocales,
          isActive: item.isActive !== false,
          sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 0,
        },
        update: {
          titleFa,
          titleEn: item.titleEn?.trim() || null,
          scope,
          allowedLocales,
          isActive: typeof item.isActive === "boolean" ? item.isActive : true,
          sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 0,
        },
      });
      categoriesUpserted += 1;

      const questions = Array.isArray(item.questions) ? item.questions : [];
      for (const q of questions) {
        const key = String(q.key ?? "").trim();
        const prompt = String(q.prompt ?? "").trim();
        const optionA = String(q.optionA ?? "").trim();
        const optionB = String(q.optionB ?? "").trim();
        const optionC = String(q.optionC ?? "").trim();
        const optionD = String(q.optionD ?? "").trim();
        const correctKey = String(q.correctKey ?? "").toUpperCase();
        const difficulty = String(q.difficulty ?? "MEDIUM").toUpperCase();
        const locale = (String(q.locale ?? "fa").trim().toLowerCase() || "fa");

        if (!key || !prompt || !optionA || !optionB || !optionC || !optionD) {
          errors.push(`سؤال ناقص رد شد (${key || "بدون key"})`);
          continue;
        }
        if (!KEYS.has(correctKey) || !DIFFS.has(difficulty)) {
          errors.push(`سؤال نامعتبر رد شد (${key})`);
          continue;
        }

        const linkSlugs = Array.from(
          new Set(
            [
              slug,
              ...(Array.isArray(q.categorySlugs)
                ? q.categorySlugs.map((s) => String(s).trim().toLowerCase())
                : []),
            ].filter(Boolean),
          ),
        );

        const linkedCats = await prisma.category.findMany({
          where: { slug: { in: linkSlugs } },
          select: { id: true, slug: true },
        });

        const questionData = {
          promptFa: prompt,
          optionA,
          optionB,
          optionC,
          optionD,
          correctKey,
          difficulty: difficulty as QuestionDifficulty,
          locale,
          isPublished: Boolean(q.isPublished),
        };

        const existing = await prisma.question.findUnique({ where: { key } });
        let questionId: string;

        if (existing) {
          await prisma.question.update({
            where: { id: existing.id },
            data: questionData,
          });
          questionId = existing.id;
        } else {
          const created = await prisma.question.create({
            data: { key, ...questionData },
          });
          questionId = created.id;
        }

        await prisma.$transaction([
          prisma.questionCategory.deleteMany({ where: { questionId } }),
          prisma.questionCategory.createMany({
            data: linkedCats.map((c) => ({ questionId, categoryId: c.id })),
            skipDuplicates: true,
          }),
        ]);

        questionsUpserted += 1;
      }
    }

    return NextResponse.json({
      ok: true,
      categoriesUpserted,
      questionsUpserted,
      errors: errors.slice(0, 20),
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "تداخل یکتا هنگام بازیابی" }, { status: 409 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
