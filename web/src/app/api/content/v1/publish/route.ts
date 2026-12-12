import { NextResponse } from "next/server";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import {
  CONTENT_PUBLISH_MAX_KEYS,
  publishQuestionsByKeys,
} from "@/lib/content-hub";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/**
 * POST — content-team publish drafts into the playable bank.
 * Body: { keys?: string[], keyPrefix?: string, dryRun?: boolean, confirm?: "PUBLISH" }
 * Only unpublished → published. Already-published keys are skipped.
 */
export async function POST(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-publish", req, actor.id), 20, 60_000);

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
    const dryRun = body.dryRun === true || confirm !== "PUBLISH";
    if (!dryRun && confirm !== "PUBLISH") {
      return NextResponse.json(
        { ok: false, error: "برای انتشار واقعی confirm باید PUBLISH باشد" },
        { status: 400 },
      );
    }

    const result = await publishQuestionsByKeys({
      keys,
      keyPrefix: keyPrefix || undefined,
      dryRun,
    });

    return NextResponse.json({
      ok: true,
      actor: { id: actor.id, kind: actor.kind },
      policy: {
        unpublishedToPublishedOnly: true,
        maxKeys: CONTENT_PUBLISH_MAX_KEYS,
        importStillForcesUnpublished: true,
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
