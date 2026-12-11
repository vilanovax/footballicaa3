import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { buildFootballerLookupKeys } from "@/lib/mystery";
import { mysteryTables } from "@/lib/mystery/db";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const { footballer } = mysteryTables();
    const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
    const rows = await footballer.findMany({
      where: q
        ? {
            OR: [
              { nameFa: { contains: q, mode: "insensitive" } },
              { nameEn: { contains: q, mode: "insensitive" } },
              { key: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { nameFa: "asc" },
      take: 200,
      include: { _count: { select: { puzzles: true } } },
    });
    return NextResponse.json({
      ok: true,
      footballers: rows.map((r) => ({
        id: r.id,
        key: r.key,
        nameFa: r.nameFa,
        nameEn: r.nameEn,
        aliases: r.aliases,
        nationalityFa: r.nationalityFa,
        positionFa: r.positionFa,
        blurbFa: r.blurbFa,
        imageUrl: r.imageUrl,
        isActive: r.isActive,
        puzzleCount: r._count.puzzles,
      })),
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { footballer } = mysteryTables();
    const body = (await req.json()) as {
      key?: string;
      nameFa?: string;
      nameEn?: string;
      aliases?: string[];
      nationalityFa?: string;
      positionFa?: string;
      blurbFa?: string;
      imageUrl?: string;
      isActive?: boolean;
    };

    const nameFa = (body.nameFa ?? "").trim();
    const key =
      (body.key ?? "").trim() ||
      nameFa
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9\u0600-\u06ff-]/gi, "") ||
      `player-${Date.now()}`;

    if (!nameFa) {
      return NextResponse.json({ ok: false, error: "نام فارسی لازم است" }, { status: 400 });
    }

    const aliases = Array.isArray(body.aliases)
      ? body.aliases.map((a) => String(a).trim()).filter(Boolean)
      : [];
    const lookupKeys = buildFootballerLookupKeys({
      nameFa,
      nameEn: body.nameEn,
      aliases,
    });

    const row = await footballer.create({
      data: {
        key,
        nameFa,
        nameEn: body.nameEn?.trim() || null,
        aliases,
        lookupKeys,
        nationalityFa: body.nationalityFa?.trim() || null,
        positionFa: body.positionFa?.trim() || null,
        blurbFa: body.blurbFa?.trim() || null,
        imageUrl: body.imageUrl?.trim() || null,
        isActive: body.isActive !== false,
      },
    });

    return NextResponse.json({ ok: true, footballer: row });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "کلید فوتبالیست تکراری است" }, { status: 400 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const { footballer } = mysteryTables();
    const body = (await req.json()) as {
      id?: string;
      key?: string;
      nameFa?: string;
      nameEn?: string | null;
      aliases?: string[];
      nationalityFa?: string | null;
      positionFa?: string | null;
      blurbFa?: string | null;
      imageUrl?: string | null;
      isActive?: boolean;
    };
    if (!body.id?.trim()) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }

    const existing = await footballer.findUnique({ where: { id: body.id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "فوتبالیست پیدا نشد" }, { status: 404 });
    }

    const nameFa = body.nameFa !== undefined ? body.nameFa.trim() : existing.nameFa;
    if (!nameFa) {
      return NextResponse.json({ ok: false, error: "نام فارسی لازم است" }, { status: 400 });
    }
    const aliases =
      body.aliases !== undefined
        ? body.aliases.map((a) => String(a).trim()).filter(Boolean)
        : existing.aliases;
    const nameEn =
      body.nameEn !== undefined ? (body.nameEn?.trim() || null) : existing.nameEn;
    const lookupKeys = buildFootballerLookupKeys({ nameFa, nameEn, aliases });

    const row = await footballer.update({
      where: { id: body.id },
      data: {
        ...(body.key !== undefined ? { key: body.key.trim() } : {}),
        nameFa,
        nameEn,
        aliases,
        lookupKeys,
        ...(body.nationalityFa !== undefined
          ? { nationalityFa: body.nationalityFa?.trim() || null }
          : {}),
        ...(body.positionFa !== undefined
          ? { positionFa: body.positionFa?.trim() || null }
          : {}),
        ...(body.blurbFa !== undefined ? { blurbFa: body.blurbFa?.trim() || null } : {}),
        ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl?.trim() || null } : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      },
    });

    return NextResponse.json({ ok: true, footballer: row });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
