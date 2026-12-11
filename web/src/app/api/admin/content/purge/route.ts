import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  getContentPack,
  purgeInScope,
  type ContentPackId,
  type QuestionScopeFilter,
} from "@/lib/content-hub";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/**
 * POST { categorySlugs?, pack?, published?, dryRun?, confirm?: "DELETE" }
 * Deletes questions matching scope. Requires confirm=DELETE when dryRun=false.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const admin = await requireAdmin();
    rateLimitOrThrow(userOrIpKey("content-purge", req, admin.id), 10, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      categorySlugs?: string[];
      category?: string;
      pack?: string;
      published?: boolean | null;
      dryRun?: boolean;
      confirm?: string;
    };

    const categorySlugs = Array.from(
      new Set(
        [
          ...(Array.isArray(body.categorySlugs) ? body.categorySlugs : []),
          body.category ? String(body.category) : "",
        ]
          .map((s) => String(s).trim().toLowerCase())
          .filter(Boolean),
      ),
    );

    const packRaw = String(body.pack ?? "").trim().toLowerCase();
    const pack = packRaw ? getContentPack(packRaw) : null;
    if (packRaw && !pack) {
      return NextResponse.json({ ok: false, error: "pack نامعتبر است" }, { status: 400 });
    }

    const scope: QuestionScopeFilter = {
      categorySlugs: categorySlugs.length ? categorySlugs : undefined,
      packId: pack?.id as ContentPackId | undefined,
      published: typeof body.published === "boolean" ? body.published : null,
    };

    if (!scope.categorySlugs?.length && !scope.packId) {
      return NextResponse.json(
        { ok: false, error: "حداقل یک دسته یا یک مود لازم است" },
        { status: 400 },
      );
    }

    const dryRun = body.dryRun !== false && body.confirm !== "DELETE";
    if (!dryRun && body.confirm !== "DELETE") {
      return NextResponse.json(
        { ok: false, error: "برای حذف واقعی confirm باید DELETE باشد" },
        { status: 400 },
      );
    }

    const result = await purgeInScope(scope, { dryRun });
    return NextResponse.json({
      ok: true,
      ...result,
      scope,
      warning:
        scope.packId === "classic"
          ? "حذف کلاسیک روی استخر Vision هم اثر می‌گذارد"
          : undefined,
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
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
