import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { validateBoardDraft, type CellDraft } from "@/lib/grid/names";

function parseCells(raw: unknown): CellDraft[][] | null {
  if (!Array.isArray(raw) || raw.length !== 9) return null;
  return raw.map((cell) => {
    if (!Array.isArray(cell)) return [];
    return cell
      .map((row) => {
        if (!row || typeof row !== "object") return null;
        const canonical = String((row as { canonical?: unknown }).canonical ?? "");
        const aliasesRaw = (row as { aliases?: unknown }).aliases;
        const aliases = Array.isArray(aliasesRaw) ? aliasesRaw.map((a) => String(a)) : [];
        return { canonical, aliases };
      })
      .filter((row): row is CellDraft => Boolean(row));
  });
}

const includeBoard = {
  category: { select: { id: true, slug: true, titleFa: true } },
  cells: {
    orderBy: { index: "asc" as const },
    include: { answers: { orderBy: { canonical: "asc" as const } } },
  },
  _count: { select: { hands: true } },
};

function mapBoard(board: {
  id: string;
  key: string;
  titleFa: string;
  locale: string;
  isPublished: boolean;
  rowLabels: string[];
  colLabels: string[];
  createdAt: Date;
  updatedAt: Date;
  category: { id: string; slug: string; titleFa: string } | null;
  cells: {
    index: number;
    answers: { canonical: string; aliases: string[] }[];
  }[];
  _count: { hands: number };
}) {
  const cells = Array.from({ length: 9 }, (_, index) => {
    const cell = board.cells.find((c) => c.index === index);
    return (cell?.answers ?? []).map((a) => ({
      canonical: a.canonical,
      aliases: a.aliases,
    }));
  });
  return {
    id: board.id,
    key: board.key,
    titleFa: board.titleFa,
    locale: board.locale,
    isPublished: board.isPublished,
    rowLabels: board.rowLabels,
    colLabels: board.colLabels,
    category: board.category,
    cells,
    handCount: board._count.hands,
    createdAt: board.createdAt,
    updatedAt: board.updatedAt,
  };
}

async function writeCells(
  boardId: string,
  cells: { canonical: string; normalized: string; aliases: string[]; lookupKeys: string[] }[][],
) {
  await prisma.gridCell.deleteMany({ where: { boardId } });
  for (let index = 0; index < 9; index++) {
    await prisma.gridCell.create({
      data: {
        boardId,
        index,
        answers: {
          create: cells[index]!.map((a) => ({
            canonical: a.canonical,
            normalized: a.normalized,
            aliases: a.aliases,
            lookupKeys: a.lookupKeys,
          })),
        },
      },
    });
  }
}

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (id) {
      const board = await prisma.gridBoard.findUnique({ where: { id }, include: includeBoard });
      if (!board) {
        return NextResponse.json({ ok: false, error: "جدول پیدا نشد" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, board: mapBoard(board) });
    }

    const q = (url.searchParams.get("q") ?? "").trim();
    const rows = await prisma.gridBoard.findMany({
      where: q
        ? {
            OR: [
              { key: { contains: q, mode: "insensitive" } },
              { titleFa: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: {
        category: { select: { titleFa: true, slug: true } },
        _count: { select: { hands: true, cells: true } },
      },
    });
    return NextResponse.json({
      ok: true,
      boards: rows.map((b) => ({
        id: b.id,
        key: b.key,
        titleFa: b.titleFa,
        locale: b.locale,
        isPublished: b.isPublished,
        categoryTitle: b.category?.titleFa ?? null,
        handCount: b._count.hands,
        updatedAt: b.updatedAt,
      })),
    });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      key?: string;
      titleFa?: string;
      locale?: string;
      categorySlug?: string;
      isPublished?: boolean;
      rowLabels?: string[];
      colLabels?: string[];
      cells?: unknown;
    };
    const key = (body.key ?? "").trim();
    const titleFa = (body.titleFa ?? "").trim();
    if (!key || !titleFa) {
      return NextResponse.json({ ok: false, error: "کلید و عنوان لازم است" }, { status: 400 });
    }
    const cells = parseCells(body.cells);
    if (!cells) {
      return NextResponse.json({ ok: false, error: "۹ خانه لازم است" }, { status: 400 });
    }
    const checked = validateBoardDraft({
      rowLabels: body.rowLabels ?? [],
      colLabels: body.colLabels ?? [],
      cells,
    });
    if (!checked.ok) {
      return NextResponse.json({ ok: false, error: checked.error }, { status: 400 });
    }
    const wantPublish = body.isPublished === true;
    if (wantPublish && checked.publishError) {
      return NextResponse.json({ ok: false, error: checked.publishError }, { status: 400 });
    }

    let categoryId: string | null = null;
    if (body.categorySlug) {
      const cat = await prisma.category.findUnique({
        where: { slug: body.categorySlug },
        select: { id: true },
      });
      if (!cat) {
        return NextResponse.json({ ok: false, error: "دسته پیدا نشد" }, { status: 400 });
      }
      categoryId = cat.id;
    }

    const board = await prisma.gridBoard.create({
      data: {
        key,
        titleFa,
        locale: (body.locale ?? "fa").trim() || "fa",
        isPublished: wantPublish && !checked.publishError,
        categoryId,
        rowLabels: checked.rowLabels,
        colLabels: checked.colLabels,
      },
    });
    await writeCells(board.id, checked.cells);

    const full = await prisma.gridBoard.findUnique({ where: { id: board.id }, include: includeBoard });
    return NextResponse.json({ ok: true, board: full ? mapBoard(full) : null });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      id?: string;
      titleFa?: string;
      locale?: string;
      categorySlug?: string | null;
      isPublished?: boolean;
      rowLabels?: string[];
      colLabels?: string[];
      cells?: unknown;
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "شناسه جدول لازم است" }, { status: 400 });
    }
    const existing = await prisma.gridBoard.findUnique({ where: { id: body.id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "جدول پیدا نشد" }, { status: 404 });
    }

    const cells = parseCells(body.cells);
    if (!cells) {
      return NextResponse.json({ ok: false, error: "۹ خانه لازم است" }, { status: 400 });
    }
    const checked = validateBoardDraft({
      rowLabels: body.rowLabels ?? existing.rowLabels,
      colLabels: body.colLabels ?? existing.colLabels,
      cells,
    });
    if (!checked.ok) {
      return NextResponse.json({ ok: false, error: checked.error }, { status: 400 });
    }
    const wantPublish = body.isPublished === true;
    if (wantPublish && checked.publishError) {
      return NextResponse.json({ ok: false, error: checked.publishError }, { status: 400 });
    }

    let categoryId: string | null | undefined = undefined;
    if (body.categorySlug === null || body.categorySlug === "") categoryId = null;
    else if (typeof body.categorySlug === "string") {
      const cat = await prisma.category.findUnique({
        where: { slug: body.categorySlug },
        select: { id: true },
      });
      if (!cat) {
        return NextResponse.json({ ok: false, error: "دسته پیدا نشد" }, { status: 400 });
      }
      categoryId = cat.id;
    }

    await prisma.gridBoard.update({
      where: { id: existing.id },
      data: {
        titleFa: (body.titleFa ?? existing.titleFa).trim(),
        locale: (body.locale ?? existing.locale).trim() || "fa",
        isPublished: wantPublish && !checked.publishError,
        ...(categoryId !== undefined ? { categoryId } : {}),
        rowLabels: checked.rowLabels,
        colLabels: checked.colLabels,
      },
    });
    await writeCells(existing.id, checked.cells);

    const full = await prisma.gridBoard.findUnique({
      where: { id: existing.id },
      include: includeBoard,
    });
    return NextResponse.json({
      ok: true,
      board: full ? mapBoard(full) : null,
      warning: !wantPublish ? checked.publishError : null,
    });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin();
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!id) return NextResponse.json({ ok: false, error: "شناسه لازم است" }, { status: 400 });
    const used = await prisma.gridHand.count({ where: { boardId: id } });
    if (used > 0) {
      return NextResponse.json(
        { ok: false, error: "این جدول داخل مسابقه استفاده شده؛ فقط پیش‌نویس را نگه دار" },
        { status: 400 },
      );
    }
    await prisma.gridBoard.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
