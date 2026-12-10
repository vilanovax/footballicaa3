import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { normalizePlayerName } from "@/lib/grid/names";
import { findPairByClubs } from "@/lib/grid/pairs";

/** Admin-only check against the pair bank or a published board snapshot. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      pairId?: string;
      boardId?: string;
      cellIndex?: number;
      clubAId?: string;
      clubBId?: string;
      name?: string;
    };
    const name = (body.name ?? "").trim();
    if (!name) {
      return NextResponse.json({ ok: false, error: "نام لازم است" }, { status: 400 });
    }
    const key = normalizePlayerName(name);

    if (body.pairId) {
      const answers = await prisma.ticTacToePairAnswer.findMany({
        where: { pairId: body.pairId },
        select: { lookupKeys: true },
      });
      const accepted = answers.some((a) => a.lookupKeys.includes(key));
      return NextResponse.json({
        ok: true,
        accepted,
        call: accepted ? "قبول شد" : "برای این جفت قبول نشد",
      });
    }

    if (body.clubAId && body.clubBId) {
      const pair = await findPairByClubs(body.clubAId, body.clubBId);
      const accepted = Boolean(pair?.answers.some((a) => a.lookupKeys.includes(key)));
      return NextResponse.json({
        ok: true,
        accepted,
        call: accepted ? "قبول شد" : "برای این جفت قبول نشد",
      });
    }

    const boardId = body.boardId ?? "";
    const cellIndex = body.cellIndex;
    if (!boardId || cellIndex === undefined || cellIndex < 0 || cellIndex > 8) {
      return NextResponse.json({ ok: false, error: "جفت یا خانه لازم است" }, { status: 400 });
    }
    const cell = await prisma.ticTacToeCell.findUnique({
      where: { boardId_index: { boardId, index: cellIndex } },
      include: { answers: { select: { lookupKeys: true } } },
    });
    if (!cell) {
      return NextResponse.json({ ok: false, error: "این خانه هنوز ذخیره نشده" }, { status: 404 });
    }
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
