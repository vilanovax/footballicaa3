import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";

const STATUSES = new Set(["OPEN", "REVIEWED", "DISMISSED"]);

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "OPEN";
    const take = Math.min(100, Math.max(1, Number(url.searchParams.get("take") ?? 40) || 40));

    const where =
      status === "ALL"
        ? {}
        : STATUSES.has(status)
          ? { status }
          : { status: "OPEN" };

    const [reports, openCount] = await Promise.all([
      prisma.questionReport.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        include: {
          question: {
            select: {
              id: true,
              key: true,
              promptFa: true,
              correctKey: true,
              isPublished: true,
            },
          },
          user: {
            select: { id: true, phone: true, displayName: true },
          },
        },
      }),
      prisma.questionReport.count({ where: { status: "OPEN" } }),
    ]);

    return NextResponse.json({ ok: true, openCount, reports });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as { id?: string; status?: string };
    const id = (body.id ?? "").trim();
    const status = (body.status ?? "").trim();

    if (!id) {
      return NextResponse.json({ ok: false, error: "شناسه گزارش لازم است" }, { status: 400 });
    }
    if (status !== "REVIEWED" && status !== "DISMISSED" && status !== "OPEN") {
      return NextResponse.json({ ok: false, error: "وضعیت نامعتبر" }, { status: 400 });
    }

    const report = await prisma.questionReport.update({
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
    });

    return NextResponse.json({ ok: true, report });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
