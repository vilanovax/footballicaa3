import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  ensureFavoriteTeamCatalog,
  sanitizeFavoriteSlug,
} from "@/lib/favorite-teams";

function cleanTitle(raw: unknown) {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 40) : "";
}

export async function GET() {
  try {
    await requireAdmin();
    await ensureFavoriteTeamCatalog();
    const teams = await prisma.favoriteTeamPick.findMany({
      orderBy: [{ sortOrder: "asc" }, { titleFa: "asc" }],
    });
    const counts = new Map<string, number>();
    try {
      const rows = await prisma.$queryRaw<{ slug: string; count: number }[]>`
        SELECT slug, COUNT(*)::int AS count
        FROM (
          SELECT DISTINCT u.id, picked.slug
          FROM "User" u
          CROSS JOIN LATERAL unnest(
            CASE
              WHEN cardinality(u."favoriteClubSlugs") > 0 THEN u."favoriteClubSlugs"
              WHEN u."favoriteClubSlug" IS NOT NULL AND u."favoriteClubSlug" <> '' THEN ARRAY[u."favoriteClubSlug"]
              ELSE ARRAY[]::text[]
            END
          ) AS picked(slug)
        ) chosen
        GROUP BY slug
      `;
      for (const row of rows) counts.set(row.slug, row.count);
    } catch {
      /* list stays usable if pick counts fail */
    }
    return NextResponse.json({
      ok: true,
      teams: teams.map((team) => ({
        ...team,
        pickCount: counts.get(team.slug) ?? 0,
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
    await ensureFavoriteTeamCatalog();
    const body = (await req.json()) as {
      titleFa?: unknown;
      slug?: unknown;
      isActive?: unknown;
    };
    const titleFa = cleanTitle(body.titleFa);
    if (titleFa.length < 2) {
      return NextResponse.json({ ok: false, error: "نام تیم لازم است" }, { status: 400 });
    }
    const duplicate = await prisma.favoriteTeamPick.findFirst({
      where: { titleFa },
      select: { id: true },
    });
    if (duplicate) {
      return NextResponse.json({ ok: false, error: "این نام قبلاً ثبت شده" }, { status: 409 });
    }
    let slug =
      typeof body.slug === "string" ? sanitizeFavoriteSlug(body.slug) : "";
    if (!slug) slug = `team-${Date.now().toString(36)}`;
    const last = await prisma.favoriteTeamPick.findFirst({
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const team = await prisma.favoriteTeamPick.create({
      data: {
        slug,
        titleFa,
        sortOrder: (last?.sortOrder ?? 0) + 10,
        isActive: body.isActive !== false,
      },
    });
    return NextResponse.json({ ok: true, team });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "این اسلاگ قبلاً ثبت شده" }, { status: 409 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      id?: unknown;
      titleFa?: unknown;
      slug?: unknown;
      isActive?: unknown;
      move?: unknown;
      moveTo?: unknown;
    };
    if (typeof body.id !== "string" || !body.id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }

    if (body.move === "up" || body.move === "down") {
      const rows = await prisma.favoriteTeamPick.findMany({
        orderBy: [{ sortOrder: "asc" }, { titleFa: "asc" }],
        select: { id: true, sortOrder: true },
      });
      const index = rows.findIndex((row) => row.id === body.id);
      const swapWith = body.move === "up" ? index - 1 : index + 1;
      if (index < 0 || swapWith < 0 || swapWith >= rows.length) {
        return NextResponse.json({ ok: true });
      }
      const current = rows[index]!;
      const other = rows[swapWith]!;
      await prisma.$transaction([
        prisma.favoriteTeamPick.update({
          where: { id: current.id },
          data: { sortOrder: other.sortOrder },
        }),
        prisma.favoriteTeamPick.update({
          where: { id: other.id },
          data: { sortOrder: current.sortOrder },
        }),
      ]);
      return NextResponse.json({ ok: true });
    }

    if (typeof body.moveTo === "number" && Number.isInteger(body.moveTo)) {
      const rows = await prisma.favoriteTeamPick.findMany({
        orderBy: [{ sortOrder: "asc" }, { titleFa: "asc" }],
        select: { id: true },
      });
      const from = rows.findIndex((row) => row.id === body.id);
      if (from < 0) {
        return NextResponse.json({ ok: false, error: "تیم پیدا نشد" }, { status: 404 });
      }
      const to = Math.max(0, Math.min(rows.length - 1, body.moveTo));
      if (from !== to) {
        const next = [...rows];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved!);
        await prisma.$transaction(
          next.map((row, index) =>
            prisma.favoriteTeamPick.update({
              where: { id: row.id },
              data: { sortOrder: (index + 1) * 10 },
            }),
          ),
        );
      }
      return NextResponse.json({ ok: true });
    }

    const data: {
      titleFa?: string;
      slug?: string;
      isActive?: boolean;
    } = {};
    if (body.titleFa !== undefined) {
      const titleFa = cleanTitle(body.titleFa);
      if (titleFa.length < 2) {
        return NextResponse.json({ ok: false, error: "نام تیم لازم است" }, { status: 400 });
      }
      const duplicate = await prisma.favoriteTeamPick.findFirst({
        where: { titleFa, NOT: { id: body.id } },
        select: { id: true },
      });
      if (duplicate) {
        return NextResponse.json({ ok: false, error: "این نام قبلاً ثبت شده" }, { status: 409 });
      }
      data.titleFa = titleFa;
    }
    if (typeof body.slug === "string") {
      const slug = sanitizeFavoriteSlug(body.slug);
      if (!slug) {
        return NextResponse.json({ ok: false, error: "اسلاگ نامعتبر" }, { status: 400 });
      }
      data.slug = slug;
    }
    if (typeof body.isActive === "boolean") data.isActive = body.isActive;

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ ok: false, error: "چیزی برای ذخیره نیست" }, { status: 400 });
    }

    const team = await prisma.favoriteTeamPick.update({
      where: { id: body.id },
      data,
    });
    return NextResponse.json({ ok: true, team });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "این اسلاگ قبلاً ثبت شده" }, { status: 409 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin();
    const id = new URL(req.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }
    await prisma.favoriteTeamPick.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
