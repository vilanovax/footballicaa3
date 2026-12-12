import { NextResponse } from "next/server";
import { Prisma, QuestionTemplate } from "@prisma/client";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import { prisma } from "@/lib/db";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/**
 * GET — list questions for dedupe / status checks.
 * Query: keyPrefix, category, published, template, limit (max 200), cursor (key)
 */
export async function GET(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-questions", req, actor.id), 40, 60_000);

    const url = new URL(req.url);
    const keyPrefix = (url.searchParams.get("keyPrefix") ?? "").trim();
    const category = (url.searchParams.get("category") ?? "").trim().toLowerCase();
    const publishedRaw = url.searchParams.get("published");
    const templateRaw = (url.searchParams.get("template") ?? "").trim().toUpperCase();
    const cursor = (url.searchParams.get("cursor") ?? "").trim();
    const limit = Math.min(
      200,
      Math.max(1, Number(url.searchParams.get("limit") || 50) || 50),
    );

    const and: Prisma.QuestionWhereInput[] = [];
    if (keyPrefix) and.push({ key: { startsWith: keyPrefix } });
    if (category) {
      and.push({ categories: { some: { category: { slug: category } } } });
    }
    if (publishedRaw === "true") and.push({ isPublished: true });
    if (publishedRaw === "false") and.push({ isPublished: false });
    if (templateRaw) {
      if (!(templateRaw in QuestionTemplate)) {
        return NextResponse.json(
          { ok: false, error: "template نامعتبر" },
          { status: 400 },
        );
      }
      and.push({
        template: QuestionTemplate[templateRaw as keyof typeof QuestionTemplate],
      });
    }
    if (cursor) and.push({ key: { gt: cursor } });

    const where: Prisma.QuestionWhereInput = and.length ? { AND: and } : {};

    const rows = await prisma.question.findMany({
      where,
      orderBy: { key: "asc" },
      take: limit,
      select: {
        key: true,
        template: true,
        difficulty: true,
        locale: true,
        isPublished: true,
        promptFa: true,
        categories: {
          select: { category: { select: { slug: true } } },
          orderBy: { category: { sortOrder: "asc" } },
        },
      },
    });

    const nextCursor =
      rows.length === limit ? rows[rows.length - 1]?.key ?? null : null;

    return NextResponse.json({
      ok: true,
      actor: { id: actor.id, kind: actor.kind },
      count: rows.length,
      nextCursor,
      questions: rows.map((q) => ({
        key: q.key,
        template: q.template,
        difficulty: q.difficulty,
        locale: q.locale,
        isPublished: q.isPublished,
        prompt: q.promptFa,
        categories: q.categories.map((c) => c.category.slug),
      })),
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    const { body, status } = contentApiErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
