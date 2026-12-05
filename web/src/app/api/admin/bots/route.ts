import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { BOT_TIER_IDS, isBotTierId } from "@/lib/bot-tiers";
import { ensureSeedBotPersonas } from "@/lib/bot-persona";

function slugify(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^\w\u0600-\u06FF-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const take = Math.min(100, Math.max(1, Number(url.searchParams.get("take") ?? "50")));
    const skip = Math.max(0, Number(url.searchParams.get("skip") ?? "0"));
    const q = (url.searchParams.get("q") ?? "").trim();
    const tier = url.searchParams.get("tier") ?? "";
    const active = url.searchParams.get("active");
    const seed = url.searchParams.get("seed") === "1";

    if (seed) {
      await ensureSeedBotPersonas();
    }

    const where: Prisma.BotPersonaWhereInput = {};
    if (active === "true") where.isActive = true;
    if (active === "false") where.isActive = false;
    if (tier && isBotTierId(tier)) where.tier = tier;
    if (q) {
      where.OR = [
        { slug: { contains: q, mode: "insensitive" } },
        { displayName: { contains: q, mode: "insensitive" } },
        { notes: { contains: q, mode: "insensitive" } },
      ];
    }

    const [total, rows] = await Promise.all([
      prisma.botPersona.count({ where }),
      prisma.botPersona.findMany({
        where,
        orderBy: [{ tier: "asc" }, { weight: "desc" }, { displayName: "asc" }],
        skip,
        take,
        include: { _count: { select: { matchPlayers: true } } },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      total,
      tiers: BOT_TIER_IDS,
      bots: rows.map((b) => ({
        id: b.id,
        slug: b.slug,
        displayName: b.displayName,
        avatarKey: b.avatarKey,
        avatarUrl: b.avatarUrl,
        tier: b.tier,
        accuracyPct: b.accuracyPct,
        weight: b.weight,
        isActive: b.isActive,
        notes: b.notes,
        matchCount: b._count.matchPlayers,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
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
    const body = (await req.json()) as {
      slug?: string;
      displayName?: string;
      avatarKey?: string;
      avatarUrl?: string | null;
      tier?: string;
      accuracyPct?: number | null;
      weight?: number;
      isActive?: boolean;
      notes?: string | null;
      seedDefaults?: boolean;
    };

    if (body.seedDefaults === true) {
      await ensureSeedBotPersonas();
      const count = await prisma.botPersona.count();
      return NextResponse.json({ ok: true, seeded: true, count });
    }

    const displayName = (body.displayName ?? "").trim();
    if (displayName.length < 2) {
      return NextResponse.json({ ok: false, error: "نام بات کوتاه است" }, { status: 400 });
    }
    if (!isBotTierId(body.tier)) {
      return NextResponse.json({ ok: false, error: "تیِر نامعتبر" }, { status: 400 });
    }

    let slug = (body.slug ?? "").trim() || slugify(displayName);
    if (!slug) slug = `bot-${Date.now().toString(36)}`;
    if (!/^[a-z0-9][a-z0-9_-]{1,47}$/i.test(slug)) {
      return NextResponse.json(
        { ok: false, error: "slug فقط حروف/عدد/خط تیره" },
        { status: 400 },
      );
    }

    let accuracyPct: number | null = null;
    if (body.accuracyPct != null && body.accuracyPct !== ("" as unknown)) {
      const n = Math.floor(Number(body.accuracyPct));
      if (!Number.isFinite(n) || n < 20 || n > 95) {
        return NextResponse.json(
          { ok: false, error: "دقت باید بین ۲۰ تا ۹۵ باشد یا خالی" },
          { status: 400 },
        );
      }
      accuracyPct = n;
    }

    const weight = Math.min(
      1000,
      Math.max(1, Math.floor(Number(body.weight ?? 100) || 100)),
    );
    const avatarKey = ((body.avatarKey ?? "bot").trim() || "bot").slice(0, 32);
    const avatarUrl =
      typeof body.avatarUrl === "string" && body.avatarUrl.trim()
        ? body.avatarUrl.trim().slice(0, 500)
        : null;
    const notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim().slice(0, 500)
        : null;

    try {
      const row = await prisma.botPersona.create({
        data: {
          slug: slug.toLowerCase(),
          displayName,
          avatarKey,
          avatarUrl,
          tier: body.tier,
          accuracyPct,
          weight,
          isActive: body.isActive !== false,
          notes,
        },
      });
      return NextResponse.json({ ok: true, bot: row });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        return NextResponse.json({ ok: false, error: "slug تکراری است" }, { status: 409 });
      }
      throw e;
    }
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      id?: string;
      displayName?: string;
      avatarKey?: string;
      avatarUrl?: string | null;
      tier?: string;
      accuracyPct?: number | null;
      weight?: number;
      isActive?: boolean;
      notes?: string | null;
      slug?: string;
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }

    const existing = await prisma.botPersona.findUnique({ where: { id: body.id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "بات پیدا نشد" }, { status: 404 });
    }

    const data: Prisma.BotPersonaUpdateInput = {};

    if (typeof body.displayName === "string") {
      const name = body.displayName.trim();
      if (name.length < 2) {
        return NextResponse.json({ ok: false, error: "نام کوتاه است" }, { status: 400 });
      }
      data.displayName = name;
    }
    if (typeof body.avatarKey === "string") {
      data.avatarKey = body.avatarKey.trim().slice(0, 32) || "bot";
    }
    if (body.avatarUrl !== undefined) {
      data.avatarUrl =
        typeof body.avatarUrl === "string" && body.avatarUrl.trim()
          ? body.avatarUrl.trim().slice(0, 500)
          : null;
    }
    if (body.tier !== undefined) {
      if (!isBotTierId(body.tier)) {
        return NextResponse.json({ ok: false, error: "تیِر نامعتبر" }, { status: 400 });
      }
      data.tier = body.tier;
    }
    if (body.accuracyPct !== undefined) {
      if (body.accuracyPct === null) {
        data.accuracyPct = null;
      } else {
        const n = Math.floor(Number(body.accuracyPct));
        if (!Number.isFinite(n) || n < 20 || n > 95) {
          return NextResponse.json(
            { ok: false, error: "دقت باید بین ۲۰ تا ۹۵ باشد یا خالی" },
            { status: 400 },
          );
        }
        data.accuracyPct = n;
      }
    }
    if (typeof body.weight === "number" && Number.isFinite(body.weight)) {
      data.weight = Math.min(1000, Math.max(1, Math.floor(body.weight)));
    }
    if (typeof body.isActive === "boolean") data.isActive = body.isActive;
    if (body.notes !== undefined) {
      data.notes =
        typeof body.notes === "string" && body.notes.trim()
          ? body.notes.trim().slice(0, 500)
          : null;
    }
    if (typeof body.slug === "string" && body.slug.trim()) {
      const slug = body.slug.trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{1,47}$/i.test(slug)) {
        return NextResponse.json({ ok: false, error: "slug نامعتبر" }, { status: 400 });
      }
      data.slug = slug;
    }

    try {
      const row = await prisma.botPersona.update({
        where: { id: body.id },
        data,
      });
      return NextResponse.json({ ok: true, bot: row });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        return NextResponse.json({ ok: false, error: "slug تکراری است" }, { status: 409 });
      }
      throw e;
    }
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json().catch(() => ({}))) as { id?: string };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }
    const existing = await prisma.botPersona.findUnique({
      where: { id: body.id },
      include: { _count: { select: { matchPlayers: true } } },
    });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "بات پیدا نشد" }, { status: 404 });
    }
    if (existing._count.matchPlayers > 0) {
      // Soft-delete preferred when history exists
      const row = await prisma.botPersona.update({
        where: { id: body.id },
        data: { isActive: false },
      });
      return NextResponse.json({
        ok: true,
        softDeleted: true,
        bot: row,
        message: "بات سابقه بازی دارد — فقط غیرفعال شد",
      });
    }
    await prisma.botPersona.delete({ where: { id: body.id } });
    return NextResponse.json({ ok: true, deleted: true });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
