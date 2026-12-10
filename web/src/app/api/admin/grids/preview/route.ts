import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { normalizePlayerName } from "@/lib/grid/names";

/** Admin-only check. Nothing is stored and the answer list is not returned. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      boardId?: string;
      cellIndex?: number;
      name?: string;
    };
    const boardId = body.boardId ?? "";
    const cellIndex = body.cellIndex;
    const name = (body.name ?? "").trim();
    if (!boardId || cellIndex === undefined || cellIndex < 0 || cellIndex > 8 || !name) {
      return NextResponse.json({ ok: false, error: "خانه و نام لازم است" }, { status: 400 });
    }
    const cell = await prisma.gridCell.findUnique({
      where: { boardId_index: { boardId, index: cellIndex } },
      include: { answers: { select: { lookupKeys: true } } },
    });
    if (!cell) {
      return NextResponse.json({ ok: false, error: "این خانه هنوز ذخیره نشده" }, { status: 404 });
    }
    const key = normalizePlayerName(name);
    const accepted = cell.answers.some((a) => a.lookupKeys.includes(key));
    return NextResponse.json({
      ok: true,
      accepted,
      call: accepted ? "قبول شد" : "برای این خانه قبول نشد",
    });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
