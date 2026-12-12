import { NextResponse } from "next/server";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import {
  exportContentPack,
  getContentPack,
  type ContentPackId,
  type QuestionScopeFilter,
} from "@/lib/content-hub";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/**
 * GET — download JSON pack for retag / QA.
 * ?category=slug&categories=a,b&pack=classic&published=true|false
 */
export async function GET(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-export", req, actor.id), 20, 60_000);

    const url = new URL(req.url);
    const categoryRaw = (url.searchParams.get("category") ?? "").trim().toLowerCase();
    const categoriesRaw = (url.searchParams.get("categories") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const packRaw = (url.searchParams.get("pack") ?? "").trim().toLowerCase();
    const publishedRaw = url.searchParams.get("published");

    const categorySlugs = Array.from(
      new Set([...(categoryRaw ? [categoryRaw] : []), ...categoriesRaw]),
    );

    const pack = packRaw ? getContentPack(packRaw) : null;
    if (packRaw && !pack) {
      return NextResponse.json({ ok: false, error: "pack نامعتبر است" }, { status: 400 });
    }

    const scope: QuestionScopeFilter = {
      categorySlugs: categorySlugs.length ? categorySlugs : undefined,
      packId: pack?.id as ContentPackId | undefined,
      published:
        publishedRaw === "true" ? true : publishedRaw === "false" ? false : null,
    };

    if (!scope.categorySlugs?.length && !scope.packId) {
      return NextResponse.json(
        { ok: false, error: "حداقل یک دسته یا یک مود (pack) لازم است" },
        { status: 400 },
      );
    }

    const payload = await exportContentPack(scope);
    const parts = [
      "footballica-content",
      scope.packId ?? "mixed",
      scope.categorySlugs?.join("-") || "allcats",
      String(Date.now()),
    ];
    const filename = `${parts.join("-")}.json`;

    return new NextResponse(
      JSON.stringify(
        {
          ...payload,
          actor: { id: actor.id, kind: actor.kind },
        },
        null,
        2,
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      },
    );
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
