import { NextResponse } from "next/server";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import {
  contentImportSchemaHelp,
  parseContentImportInput,
  runContentImport,
} from "@/lib/content-import";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/**
 * POST — content-team bulk upsert (Bearer).
 * Always forceUnpublished + no category create.
 * Query/body dryRun=true → validate without writes.
 */
export async function POST(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-import", req, actor.id), 30, 60_000);

    const url = new URL(req.url);
    const body = (await req.json().catch(() => null)) as unknown;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "JSON لازم است" }, { status: 400 });
    }

    const root = body as Record<string, unknown>;
    const dryRun =
      root.dryRun === true ||
      url.searchParams.get("dryRun") === "1" ||
      url.searchParams.get("dryRun") === "true";

    const parsed = parseContentImportInput(body);
    if (!parsed.payload) {
      return NextResponse.json(
        { ok: false, error: parsed.error || "ورودی نامعتبر" },
        { status: 400 },
      );
    }

    const report = await runContentImport(parsed.payload, {
      dryRun,
      forceUnpublished: true,
      allowCategoryCreate: false,
    });

    return NextResponse.json({
      ok: report.ok,
      dryRun: report.dryRun,
      version: report.version,
      actor: { id: actor.id, kind: actor.kind },
      policy: {
        forceUnpublished: true,
        allowCategoryCreate: false,
        publishEndpoint: "/api/content/v1/publish",
      },
      totals: report.totals,
      rows: report.rows,
      errorSummary: report.errorSummary,
      schema: dryRun ? contentImportSchemaHelp() : undefined,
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
