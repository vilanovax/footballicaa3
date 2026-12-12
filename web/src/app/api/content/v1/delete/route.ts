import { NextResponse } from "next/server";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import {
  CONTENT_DELETE_MAX_KEYS,
  deleteUnpublishedQuestions,
} from "@/lib/content-hub";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/**
 * POST — content-team delete for sample / bad drafts.
 * Body: { keys?: string[], keyPrefix?: string, dryRun?: boolean, confirm?: "DELETE" }
 * Only unpublished questions are removed. Published rows are skipped.
 */
export async function POST(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-delete", req, actor.id), 15, 60_000);

    const body = (await req.json().catch(() => null)) as {
      keys?: unknown;
      keyPrefix?: unknown;
      dryRun?: unknown;
      confirm?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "JSON لازم است" }, { status: 400 });
    }

    const keys = Array.isArray(body.keys)
      ? body.keys.map((k) => String(k).trim()).filter(Boolean)
      : [];
    const keyPrefix =
      typeof body.keyPrefix === "string" ? body.keyPrefix.trim() : "";

    if (!keys.length && !keyPrefix) {
      return NextResponse.json(
        { ok: false, error: "keys یا keyPrefix لازم است" },
        { status: 400 },
      );
    }

    const confirm = String(body.confirm ?? "").trim();
    const dryRun = body.dryRun === true || confirm !== "DELETE";
    if (!dryRun && confirm !== "DELETE") {
      return NextResponse.json(
        { ok: false, error: "برای حذف واقعی confirm باید DELETE باشد" },
        { status: 400 },
      );
    }

    const result = await deleteUnpublishedQuestions({
      keys,
      keyPrefix: keyPrefix || undefined,
      dryRun,
    });

    return NextResponse.json({
      ok: true,
      actor: { id: actor.id, kind: actor.kind },
      policy: {
        unpublishedOnly: true,
        maxKeys: CONTENT_DELETE_MAX_KEYS,
        publishDeleteViaThisApi: false,
      },
      ...result,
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
