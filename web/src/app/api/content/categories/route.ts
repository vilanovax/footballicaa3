import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseLocale, parseMarket } from "@/lib/content";

/** List active categories visible for market + locale. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const market = parseMarket(url.searchParams.get("market"));
  const locale = parseLocale(url.searchParams.get("locale") ?? "fa");

  const includeClubs = url.searchParams.get("includeClubs") === "1";
  const categories = await prisma.category.findMany({
    where: {
      isActive: true,
      allowedLocales: { has: locale },
      ...(includeClubs ? {} : { kind: { not: "CLUB" } }),
      ...(market === "GLOBAL" ? { scope: "GLOBAL" } : {}),
    },
    orderBy: { sortOrder: "asc" },
    select: {
      slug: true,
      titleFa: true,
      titleEn: true,
      scope: true,
      kind: true,
      sortOrder: true,
      _count: { select: { questions: true } },
    },
  });

  return NextResponse.json({
    ok: true,
    market,
    locale,
    categories: categories.map((c) => ({
      slug: c.slug,
      titleFa: c.titleFa,
      titleEn: c.titleEn,
      scope: c.scope,
      kind: c.kind,
      questionLinks: c._count.questions,
    })),
  });
}
