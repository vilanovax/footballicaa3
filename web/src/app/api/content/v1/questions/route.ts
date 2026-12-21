import { NextResponse } from "next/server";
import { Prisma, QuestionTemplate } from "@prisma/client";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import { prisma } from "@/lib/db";
import {
  getContentQuestionByKey,
  patchContentQuestion,
  type ContentQuestionFix,
} from "@/lib/content-question-edit";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/**
 * GET — list questions for dedupe / status checks.
 * Query: key (full row), keyPrefix, category, published, template, limit (max 200), cursor (key)
 */
export async function GET(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-questions", req, actor.id), 40, 60_000);

    const url = new URL(req.url);
    const exactKey = (url.searchParams.get("key") ?? "").trim();
    if (exactKey) {
      const question = await getContentQuestionByKey(exactKey);
      return NextResponse.json({
        ok: true,
        actor: { id: actor.id, kind: actor.kind },
        question,
      });
    }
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

/**
 * PATCH — fix a question by key (prompt / options / correct / difficulty / categories).
 * Body: { key, prompt?, options?[4], correct?, difficulty?, categories?, payload?, isPublished? }
 */
export async function PATCH(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-questions-patch", req, actor.id), 40, 60_000);

    const body = (await req.json().catch(() => null)) as ContentQuestionFix | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "JSON لازم است" }, { status: 400 });
    }

    const question = await patchContentQuestion(body);
    return NextResponse.json({
      ok: true,
      actor: { id: actor.id, kind: actor.kind },
      question,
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
