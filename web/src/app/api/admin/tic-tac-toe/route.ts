import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { PAIR_MIN_ANSWERS, resolveBoardCells, writeBoardSnapshot } from "@/lib/grid/pairs";

const includeBoard = {
  category: { select: { id: true, slug: true, titleFa: true } },
  cells: {
    orderBy: { index: "asc" as const },
    include: { answers: { orderBy: { canonical: "asc" as const } } },
  },
  _count: { select: { hands: true } },
};

function mapBoard(
  board: {
    id: string;
    key: string;
    titleFa: string;
    locale: string;
    isPublished: boolean;
    rowClubIds: string[];
    colClubIds: string[];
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
  },
  live?: { counts: number[]; publishError: string | null },
) {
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
    rowClubIds: board.rowClubIds,
    colClubIds: board.colClubIds,
    rowLabels: board.rowLabels,
    colLabels: board.colLabels,
    category: board.category,
    cells,
    cellCounts: live?.counts ?? cells.map((c) => c.length),
    publishError: live?.publishError ?? null,
    handCount: board._count.hands,
    createdAt: board.createdAt,
    updatedAt: board.updatedAt,
    minAnswers: PAIR_MIN_ANSWERS,
  };
}

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (id) {
      const board = await prisma.ticTacToe.findUnique({ where: { id }, include: includeBoard });
      if (!board) {
        return NextResponse.json({ ok: false, error: "جدول پیدا نشد" }, { status: 404 });
      }
      let live: { counts: number[]; publishError: string | null } | undefined;
      if (board.rowClubIds.length === 3 && board.colClubIds.length === 3) {
        const resolved = await resolveBoardCells(board.rowClubIds, board.colClubIds);
        if (resolved.ok) {
          live = { counts: resolved.counts, publishError: resolved.publishError };
        }
      }
      return NextResponse.json({ ok: true, board: mapBoard(board, live) });
    }

    const q = (url.searchParams.get("q") ?? "").trim();
    const rows = await prisma.ticTacToe.findMany({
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
        _count: { select: { hands: true } },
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
        rowLabels: b.rowLabels,
        colLabels: b.colLabels,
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
      isPublished?: boolean;
      rowClubIds?: string[];
      colClubIds?: string[];
    };
    const key = (body.key ?? "").trim();
    const titleFa = (body.titleFa ?? "").trim();
    if (!key || !titleFa) {
      return NextResponse.json({ ok: false, error: "کلید و عنوان لازم است" }, { status: 400 });
    }
    const rowClubIds = body.rowClubIds ?? [];
    const colClubIds = body.colClubIds ?? [];
    const resolved = await resolveBoardCells(rowClubIds, colClubIds);
    if (!resolved.ok) {
      return NextResponse.json({ ok: false, error: resolved.error }, { status: 400 });
    }
    const wantPublish = body.isPublished === true;
    if (wantPublish && resolved.publishError) {
      return NextResponse.json({ ok: false, error: resolved.publishError }, { status: 400 });
    }

    const board = await prisma.ticTacToe.create({
      data: {
        key,
        titleFa,
        locale: (body.locale ?? "fa").trim() || "fa",
        isPublished: wantPublish && !resolved.publishError,
        rowClubIds,
        colClubIds,
        rowLabels: resolved.rowLabels,
        colLabels: resolved.colLabels,
      },
    });
    await writeBoardSnapshot(board.id, resolved.cells);
    const full = await prisma.ticTacToe.findUnique({ where: { id: board.id }, include: includeBoard });
    return NextResponse.json({
      ok: true,
      board: full
        ? mapBoard(full, { counts: resolved.counts, publishError: resolved.publishError })
        : null,
    });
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
      isPublished?: boolean;
      rowClubIds?: string[];
      colClubIds?: string[];
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "شناسه جدول لازم است" }, { status: 400 });
    }
    const existing = await prisma.ticTacToe.findUnique({ where: { id: body.id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "جدول پیدا نشد" }, { status: 404 });
    }
    const rowClubIds = body.rowClubIds ?? existing.rowClubIds;
    const colClubIds = body.colClubIds ?? existing.colClubIds;
    const resolved = await resolveBoardCells(rowClubIds, colClubIds);
    if (!resolved.ok) {
      return NextResponse.json({ ok: false, error: resolved.error }, { status: 400 });
    }
    const wantPublish = body.isPublished === true;
    if (wantPublish && resolved.publishError) {
      return NextResponse.json({ ok: false, error: resolved.publishError }, { status: 400 });
    }

    await prisma.ticTacToe.update({
      where: { id: existing.id },
      data: {
        titleFa: (body.titleFa ?? existing.titleFa).trim(),
        locale: (body.locale ?? existing.locale).trim() || "fa",
        isPublished: wantPublish && !resolved.publishError,
        rowClubIds,
        colClubIds,
        rowLabels: resolved.rowLabels,
        colLabels: resolved.colLabels,
      },
    });
    await writeBoardSnapshot(existing.id, resolved.cells);
    const full = await prisma.ticTacToe.findUnique({
      where: { id: existing.id },
      include: includeBoard,
    });
    return NextResponse.json({
      ok: true,
      board: full
        ? mapBoard(full, { counts: resolved.counts, publishError: resolved.publishError })
        : null,
      warning: !wantPublish ? resolved.publishError : null,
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
    const used = await prisma.ticTacToeHand.count({ where: { boardId: id } });
    if (used > 0) {
      return NextResponse.json(
        { ok: false, error: "این جدول داخل مسابقه استفاده شده؛ فقط پیش‌نویس را نگه دار" },
        { status: 400 },
      );
    }
    await prisma.ticTacToe.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
