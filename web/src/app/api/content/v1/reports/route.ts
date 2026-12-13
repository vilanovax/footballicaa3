import { NextResponse } from "next/server";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import {
  listQuestionReports,
  patchQuestionReport,
  QUESTION_REPORT_REASON_FA,
  QUESTION_REPORT_STATUS_FA,
} from "@/lib/question-reports";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-4)}`;
}

/**
 * GET — content-team report queue.
 * Query: status=OPEN|REVIEWED|DISMISSED|ALL , reason=…|ALL , questionKey= , take= , skip=
 */
export async function GET(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-reports-get", req, actor.id), 60, 60_000);

    const url = new URL(req.url);
    const data = await listQuestionReports({
      status: url.searchParams.get("status") ?? "OPEN",
      reason: url.searchParams.get("reason") ?? "ALL",
      questionKey: url.searchParams.get("questionKey") ?? "",
      take: Number(url.searchParams.get("take") ?? 40),
      skip: Number(url.searchParams.get("skip") ?? 0),
    });

    return NextResponse.json({
      ok: true,
      actor: { id: actor.id, kind: actor.kind },
      labels: {
        statusFa: QUESTION_REPORT_STATUS_FA,
        reasonFa: QUESTION_REPORT_REASON_FA,
      },
      ...data,
      reports: data.reports.map((r) => ({
        id: r.id,
        reason: r.reason,
        note: r.note,
        status: r.status,
        createdAt: r.createdAt,
        reviewedAt: r.reviewedAt,
        question: r.question,
        user: {
          id: r.user.id,
          displayName: r.user.displayName,
          phoneMasked: maskPhone(r.user.phone),
        },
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
 * PATCH — mark report REVIEWED / DISMISSED / OPEN; optional unpublish linked question.
 * Body: { id, status, unpublish? }
 */
export async function PATCH(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-reports-patch", req, actor.id), 40, 60_000);

    const body = (await req.json().catch(() => null)) as {
      id?: unknown;
      status?: unknown;
      unpublish?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "JSON لازم است" }, { status: 400 });
    }

    const result = await patchQuestionReport({
      id: String(body.id ?? ""),
      status: String(body.status ?? ""),
      unpublish: body.unpublish === true,
    });

    return NextResponse.json({
      ok: true,
      actor: { id: actor.id, kind: actor.kind },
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
