import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  listQuestionReports,
  patchQuestionReport,
} from "@/lib/question-reports";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const data = await listQuestionReports({
      status: url.searchParams.get("status") ?? "OPEN",
      reason: url.searchParams.get("reason") ?? "ALL",
      take: Number(url.searchParams.get("take") ?? 40),
      skip: Number(url.searchParams.get("skip") ?? 0),
    });

    return NextResponse.json({
      ok: true,
      openCount: data.openCount,
      reviewedCount: data.reviewedCount,
      dismissedCount: data.dismissedCount,
      openWrongCount: data.openWrongCount,
      matchedCount: data.matchedCount,
      reasonCounts: data.reasonCounts,
      reports: data.reports,
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      id?: string;
      status?: string;
      unpublish?: boolean;
    };

    const result = await patchQuestionReport({
      id: body.id ?? "",
      status: body.status ?? "",
      unpublish: body.unpublish === true,
    });

    return NextResponse.json({
      ok: true,
      report: result.report,
      unpublished: result.unpublished,
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
