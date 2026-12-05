import { NextResponse } from "next/server";
import { ContentScope } from "@prisma/client";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const lite = new URL(req.url).searchParams.get("lite") === "1";

    if (lite) {
      const rows = await prisma.category.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, slug: true, titleFa: true, scope: true },
      });
      return NextResponse.json(
        { ok: true, categories: rows },
        { headers: { "Cache-Control": "private, max-age=30" } },
      );
    }

    const rows = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { questions: true } } },
    });
    return NextResponse.json(
      {
        ok: true,
        categories: rows.map((c) => ({
          id: c.id,
          slug: c.slug,
          titleFa: c.titleFa,
          titleEn: c.titleEn,
          scope: c.scope,
          allowedLocales: c.allowedLocales,
          isActive: c.isActive,
          sortOrder: c.sortOrder,
          questionLinks: c._count.questions,
        })),
      },
      { headers: { "Cache-Control": "private, max-age=10" } },
    );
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
      titleFa?: string;
      titleEn?: string;
      scope?: string;
      allowedLocales?: string[];
      isActive?: boolean;
      sortOrder?: number;
    };
    const slug = (body.slug ?? "").trim().toLowerCase();
    const titleFa = (body.titleFa ?? "").trim();
    if (!slug || !titleFa) {
      return NextResponse.json({ ok: false, error: "slug و titleFa لازم است" }, { status: 400 });
    }
    const scope = body.scope === "IRAN_ONLY" ? ContentScope.IRAN_ONLY : ContentScope.GLOBAL;
    const row = await prisma.category.create({
      data: {
        slug,
        titleFa,
        titleEn: body.titleEn?.trim() || null,
        scope,
        allowedLocales: Array.isArray(body.allowedLocales) && body.allowedLocales.length
          ? body.allowedLocales
          : ["fa"],
        isActive: body.isActive !== false,
        sortOrder: typeof body.sortOrder === "number" ? body.sortOrder : 0,
      },
    });
    return NextResponse.json({ ok: true, category: row });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "slug تکراری است" }, { status: 409 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      id?: string;
      titleFa?: string;
      titleEn?: string | null;
      scope?: string;
      allowedLocales?: string[];
      isActive?: boolean;
      sortOrder?: number;
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }
    const row = await prisma.category.update({
      where: { id: body.id },
      data: {
        ...(typeof body.titleFa === "string" ? { titleFa: body.titleFa.trim() } : {}),
        ...(body.titleEn !== undefined
          ? { titleEn: body.titleEn ? String(body.titleEn).trim() : null }
          : {}),
        ...(body.scope
          ? {
              scope:
                body.scope === "IRAN_ONLY" ? ContentScope.IRAN_ONLY : ContentScope.GLOBAL,
            }
          : {}),
        ...(Array.isArray(body.allowedLocales)
          ? { allowedLocales: body.allowedLocales }
          : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
        ...(typeof body.sortOrder === "number" ? { sortOrder: body.sortOrder } : {}),
      },
    });
    return NextResponse.json({ ok: true, category: row });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
