import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizePlayerName, rankFootballerHits } from "@/lib/mystery";
import { rateLimitOrThrow, userOrIpKey } from "@/lib/security";

export async function GET(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("mystery-search", req, user.id), 60, 60_000);

    const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
    const normalized = normalizePlayerName(q);
    if (normalized.length < 2) {
      return NextResponse.json({ ok: true, results: [] });
    }

    // Small active bank: load + rank in memory (prefix / alias friendly).
    const rows = await prisma.footballer.findMany({
      where: { isActive: true },
      select: {
        id: true,
        nameFa: true,
        nameEn: true,
        nationalityFa: true,
        positionFa: true,
        lookupKeys: true,
      },
      take: 800,
      orderBy: { nameFa: "asc" },
    });

    const results = rankFootballerHits(q, rows, 12);
    return NextResponse.json({ ok: true, results });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "rate" },
        { status: Number((error as { status: number }).status) },
      );
    }
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
