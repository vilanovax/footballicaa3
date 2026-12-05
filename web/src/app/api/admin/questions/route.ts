import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

function adminPhones() {
  return (process.env.ADMIN_PHONES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) {
    throw Object.assign(new Error("وارد شو"), { status: 401 });
  }
  const allow = adminPhones();
  if (allow.length === 0 || !allow.includes(user.phone)) {
    throw Object.assign(new Error("دسترسی ادمین نداری"), { status: 403 });
  }
  return user;
}

/** Minimal admin: list recent questions. Guarded by ADMIN_PHONES. */
export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const take = Math.min(50, Math.max(1, Number(url.searchParams.get("take") ?? "20")));
    const rows = await prisma.question.findMany({
      orderBy: { updatedAt: "desc" },
      take,
      select: {
        id: true,
        key: true,
        promptFa: true,
        isPublished: true,
        locale: true,
        difficulty: true,
        categories: {
          select: { category: { select: { slug: true, titleFa: true } } },
        },
      },
    });
    return NextResponse.json({
      ok: true,
      questions: rows.map((q) => ({
        id: q.id,
        key: q.key,
        prompt: q.promptFa,
        isPublished: q.isPublished,
        locale: q.locale,
        difficulty: q.difficulty,
        categories: q.categories.map((c) => c.category.slug),
      })),
    });
  } catch (error) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: Number.isFinite(status) ? status : 500 },
    );
  }
}

/** Toggle publish flag: { id, isPublished } */
export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as { id?: string; isPublished?: boolean };
    if (!body.id || typeof body.isPublished !== "boolean") {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }
    const row = await prisma.question.update({
      where: { id: body.id },
      data: { isPublished: body.isPublished },
      select: { id: true, key: true, isPublished: true },
    });
    return NextResponse.json({ ok: true, question: row });
  } catch (error) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: Number.isFinite(status) ? status : 500 },
    );
  }
}
