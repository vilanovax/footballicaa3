import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { QUESTION_REPORT_REASON_IDS } from "@/lib/question-reports";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** Player report against a published question — content team reviews in /admin/reports. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("q-report", req, user.id), 10, 60_000);

    const body = (await req.json()) as {
      questionId?: string;
      reason?: string;
      note?: string;
    };

    const questionId = (body.questionId ?? "").trim();
    const reason = (body.reason ?? "").trim();
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;

    if (!questionId) {
      return NextResponse.json({ ok: false, error: "سؤال مشخص نیست" }, { status: 400 });
    }
    if (!QUESTION_REPORT_REASON_IDS.has(reason)) {
      return NextResponse.json({ ok: false, error: "دلیل گزارش نامعتبر" }, { status: 400 });
    }

    const question = await prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, isPublished: true },
    });
    if (!question) {
      return NextResponse.json({ ok: false, error: "سؤال پیدا نشد" }, { status: 404 });
    }

    const recent = await prisma.questionReport.count({
      where: {
        userId: user.id,
        questionId,
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });
    if (recent > 0) {
      return NextResponse.json(
        { ok: false, error: "امروز برای این سؤال گزارش دادی" },
        { status: 409 },
      );
    }

    const report = await prisma.questionReport.create({
      data: {
        questionId,
        userId: user.id,
        reason,
        note: note || null,
        status: "OPEN",
      },
      select: { id: true, status: true, createdAt: true, reason: true },
    });

    return NextResponse.json({ ok: true, report });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
