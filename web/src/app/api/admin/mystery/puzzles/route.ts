import { NextResponse } from "next/server";
import type { Prisma, QuestionDifficulty } from "@prisma/client";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { parseClues } from "@/lib/mystery";
import { mysteryTables } from "@/lib/mystery/db";

function serializePuzzle(row: {
  id: string;
  key: string;
  titleFa: string | null;
  categorySlug: string;
  difficulty: QuestionDifficulty;
  clues: unknown;
  wrongAnswerPenalty: number;
  minimumCorrectScore: number;
  status: string;
  isPublished: boolean;
  version: number;
  locale: string;
  footballerId: string;
  footballer?: { id: string; nameFa: string; nameEn: string | null; key: string };
}) {
  const parsed = parseClues(row.clues);
  return {
    id: row.id,
    key: row.key,
    titleFa: row.titleFa,
    categorySlug: row.categorySlug,
    difficulty: row.difficulty,
    clues: parsed.ok ? parsed.clues : row.clues,
    wrongAnswerPenalty: row.wrongAnswerPenalty,
    minimumCorrectScore: row.minimumCorrectScore,
    status: row.status,
    isPublished: row.isPublished,
    version: row.version,
    locale: row.locale,
    footballerId: row.footballerId,
    footballer: row.footballer
      ? {
          id: row.footballer.id,
          key: row.footballer.key,
          nameFa: row.footballer.nameFa,
          nameEn: row.footballer.nameEn,
        }
      : undefined,
  };
}

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const { mysteryPuzzle } = mysteryTables();
    const url = new URL(req.url);
    const published = url.searchParams.get("published");
    const categorySlug = url.searchParams.get("categorySlug")?.trim();

    const rows = await mysteryPuzzle.findMany({
      where: {
        ...(published === "1" ? { isPublished: true } : {}),
        ...(published === "0" ? { isPublished: false } : {}),
        ...(categorySlug ? { categorySlug } : {}),
      },
      include: {
        footballer: { select: { id: true, key: true, nameFa: true, nameEn: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });

    return NextResponse.json({
      ok: true,
      puzzles: rows.map((r) => serializePuzzle(r)),
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { footballer: fbTable, mysteryPuzzle } = mysteryTables();
    const body = (await req.json()) as {
      key?: string;
      footballerId?: string;
      titleFa?: string;
      categorySlug?: string;
      difficulty?: string;
      clues?: unknown;
      wrongAnswerPenalty?: number;
      minimumCorrectScore?: number;
      publish?: boolean;
    };

    if (!body.footballerId?.trim()) {
      return NextResponse.json({ ok: false, error: "فوتبالیست لازم است" }, { status: 400 });
    }
    const parsed = parseClues(body.clues);
    if (!parsed.ok) {
      return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
    }

    const footballer = await fbTable.findUnique({
      where: { id: body.footballerId },
    });
    if (!footballer) {
      return NextResponse.json({ ok: false, error: "فوتبالیست پیدا نشد" }, { status: 404 });
    }

    const key =
      (body.key ?? "").trim() ||
      `mystery-${footballer.key}-${Date.now().toString(36)}`;
    const publish = body.publish === true;

    const row = await mysteryPuzzle.create({
      data: {
        key,
        footballerId: footballer.id,
        titleFa: body.titleFa?.trim() || null,
        categorySlug: body.categorySlug?.trim() || "world_football",
        difficulty: (["EASY", "MEDIUM", "HARD", "EXPERT", "LEGENDARY"].includes(
          body.difficulty ?? "",
        )
          ? body.difficulty
          : "MEDIUM") as QuestionDifficulty,
        clues: parsed.clues as Prisma.InputJsonValue,
        wrongAnswerPenalty:
          typeof body.wrongAnswerPenalty === "number" ? body.wrongAnswerPenalty : 5,
        minimumCorrectScore:
          typeof body.minimumCorrectScore === "number" ? body.minimumCorrectScore : 5,
        status: publish ? "PUBLISHED" : "DRAFT",
        isPublished: publish,
        version: 1,
        locale: "fa",
      },
      include: {
        footballer: { select: { id: true, key: true, nameFa: true, nameEn: true } },
      },
    });

    return NextResponse.json({ ok: true, puzzle: serializePuzzle(row) });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "کلید معما تکراری است" }, { status: 400 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const { footballer: fbTable, mysteryPuzzle } = mysteryTables();
    const body = (await req.json()) as {
      id?: string;
      key?: string;
      footballerId?: string;
      titleFa?: string | null;
      categorySlug?: string;
      difficulty?: string;
      clues?: unknown;
      wrongAnswerPenalty?: number;
      minimumCorrectScore?: number;
      publish?: boolean;
      unpublish?: boolean;
    };

    if (!body.id?.trim()) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }

    const existing = await mysteryPuzzle.findUnique({ where: { id: body.id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "معما پیدا نشد" }, { status: 404 });
    }

    let cluesData: Prisma.InputJsonValue | undefined;
    let bumpVersion = false;
    if (body.clues !== undefined) {
      const parsed = parseClues(body.clues);
      if (!parsed.ok) {
        return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
      }
      cluesData = parsed.clues;
      bumpVersion = true;
    }

    if (body.footballerId) {
      const fb = await fbTable.findUnique({ where: { id: body.footballerId } });
      if (!fb) {
        return NextResponse.json({ ok: false, error: "فوتبالیست پیدا نشد" }, { status: 404 });
      }
    }

    const publish =
      body.publish === true ? true : body.unpublish === true ? false : existing.isPublished;

    const row = await mysteryPuzzle.update({
      where: { id: body.id },
      data: {
        ...(body.key !== undefined ? { key: body.key.trim() } : {}),
        ...(body.footballerId ? { footballerId: body.footballerId } : {}),
        ...(body.titleFa !== undefined ? { titleFa: body.titleFa?.trim() || null } : {}),
        ...(body.categorySlug !== undefined
          ? { categorySlug: body.categorySlug.trim() || "world_football" }
          : {}),
        ...(body.difficulty &&
        ["EASY", "MEDIUM", "HARD", "EXPERT", "LEGENDARY"].includes(body.difficulty)
          ? { difficulty: body.difficulty as QuestionDifficulty }
          : {}),
        ...(cluesData !== undefined ? { clues: cluesData } : {}),
        ...(typeof body.wrongAnswerPenalty === "number"
          ? { wrongAnswerPenalty: body.wrongAnswerPenalty }
          : {}),
        ...(typeof body.minimumCorrectScore === "number"
          ? { minimumCorrectScore: body.minimumCorrectScore }
          : {}),
        isPublished: publish,
        status: publish ? "PUBLISHED" : "DRAFT",
        ...(bumpVersion ? { version: { increment: 1 } } : {}),
      },
      include: {
        footballer: { select: { id: true, key: true, nameFa: true, nameEn: true } },
      },
    });

    return NextResponse.json({ ok: true, puzzle: serializePuzzle(row) });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
