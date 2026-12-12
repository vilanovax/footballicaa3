import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { QUESTION_REPORT_REASON_IDS } from "@/lib/question-reports";

const STATUSES = new Set(["OPEN", "REVIEWED", "DISMISSED"]);

const questionSelect = {
  id: true,
  key: true,
  promptFa: true,
  optionA: true,
  optionB: true,
  optionC: true,
  optionD: true,
  correctKey: true,
  difficulty: true,
  template: true,
  isPublished: true,
  locale: true,
} as const;

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "OPEN";
    const reason = (url.searchParams.get("reason") ?? "ALL").trim();
    const take = Math.min(100, Math.max(1, Number(url.searchParams.get("take") ?? 40) || 40));

    const where: {
      status?: string;
      reason?: string;
    } = {};

    if (status !== "ALL" && STATUSES.has(status)) {
      where.status = status;
    } else if (status !== "ALL") {
      where.status = "OPEN";
    }

    if (reason !== "ALL" && QUESTION_REPORT_REASON_IDS.has(reason)) {
      where.reason = reason;
    }

    const [reports, openCount, openWrongCount, reasonCounts] = await Promise.all([
      prisma.questionReport.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        include: {
          question: { select: questionSelect },
          user: {
            select: { id: true, phone: true, displayName: true },
          },
        },
      }),
      prisma.questionReport.count({ where: { status: "OPEN" } }),
      prisma.questionReport.count({
        where: { status: "OPEN", reason: "wrong_answer" },
      }),
      prisma.questionReport.groupBy({
        by: ["reason"],
        where: { status: "OPEN" },
        _count: { _all: true },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      openCount,
      openWrongCount,
      reasonCounts: Object.fromEntries(
        reasonCounts.map((r) => [r.reason, r._count._all]),
      ),
      reports,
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
      /** Also unpublish the linked question (soft take-down while content fixes). */
      unpublish?: boolean;
    };
    const id = (body.id ?? "").trim();
    const status = (body.status ?? "").trim();
    const unpublish = body.unpublish === true;

    if (!id) {
      return NextResponse.json({ ok: false, error: "شناسه گزارش لازم است" }, { status: 400 });
    }
    if (status !== "REVIEWED" && status !== "DISMISSED" && status !== "OPEN") {
      return NextResponse.json({ ok: false, error: "وضعیت نامعتبر" }, { status: 400 });
    }

    const existing = await prisma.questionReport.findUnique({
      where: { id },
      select: { id: true, questionId: true },
    });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "گزارش پیدا نشد" }, { status: 404 });
    }

    const [report] = await prisma.$transaction([
      prisma.questionReport.update({
        where: { id },
        data: {
          status,
          reviewedAt: status === "OPEN" ? null : new Date(),
        },
        select: {
          id: true,
          status: true,
          reviewedAt: true,
          reason: true,
          questionId: true,
        },
      }),
      ...(unpublish
        ? [
            prisma.question.update({
              where: { id: existing.questionId },
              data: { isPublished: false },
              select: { id: true, isPublished: true },
            }),
          ]
        : []),
    ]);

    return NextResponse.json({
      ok: true,
      report,
      unpublished: unpublish,
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
