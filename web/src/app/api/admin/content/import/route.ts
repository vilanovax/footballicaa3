import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  contentImportSchemaHelp,
  parseContentImportInput,
  runContentImport,
} from "@/lib/content-import";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** GET — schema help for content team tooling. */
export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ ok: true, schema: contentImportSchemaHelp() });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

/**
 * POST — bulk upsert questions (+ optional categories).
 * Body: ContentImportPayload | legacy category backup | { questions: [...] }
 * Query/body dryRun=true → validate + report without writes.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const admin = await requireAdmin();
    rateLimitOrThrow(userOrIpKey("content-import", req, admin.id), 20, 60_000);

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

    const report = await runContentImport(parsed.payload, { dryRun });
    return NextResponse.json({
      ok: report.ok,
      dryRun: report.dryRun,
      version: report.version,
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
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
