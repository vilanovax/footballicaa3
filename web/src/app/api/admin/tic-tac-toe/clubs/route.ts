import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { slugifyClubKey } from "@/lib/grid/pairs";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
    const clubs = await prisma.ticTacToeClub.findMany({
      where: q
        ? {
            OR: [
              { key: { contains: q, mode: "insensitive" } },
              { titleFa: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { titleFa: "asc" },
      take: 100,
      include: {
        _count: { select: { pairsLow: true, pairsHigh: true } },
      },
    });
    return NextResponse.json({
      ok: true,
      clubs: clubs.map((c) => ({
        id: c.id,
        key: c.key,
        titleFa: c.titleFa,
        locale: c.locale,
        pairCount: c._count.pairsLow + c._count.pairsHigh,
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
    const body = (await req.json()) as { titleFa?: string; key?: string; locale?: string };
    const titleFa = (body.titleFa ?? "").trim();
    if (!titleFa) {
      return NextResponse.json({ ok: false, error: "نام باشگاه لازم است" }, { status: 400 });
    }
    let key = (body.key ?? "").trim() || slugifyClubKey(titleFa);
    for (let i = 0; i < 8; i++) {
      const hit = await prisma.ticTacToeClub.findUnique({ where: { key }, select: { id: true } });
      if (!hit) break;
      key = `${slugifyClubKey(titleFa)}-${i + 2}`;
    }
    const club = await prisma.ticTacToeClub.create({
      data: {
        key,
        titleFa,
        locale: (body.locale ?? "fa").trim() || "fa",
      },
    });
    return NextResponse.json({ ok: true, club });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as { id?: string; titleFa?: string };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "شناسه لازم است" }, { status: 400 });
    }
    const titleFa = (body.titleFa ?? "").trim();
    if (!titleFa) {
      return NextResponse.json({ ok: false, error: "نام باشگاه لازم است" }, { status: 400 });
    }
    const club = await prisma.ticTacToeClub.update({
      where: { id: body.id },
      data: { titleFa },
    });
    return NextResponse.json({ ok: true, club });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
