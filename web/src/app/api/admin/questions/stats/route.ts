import { NextResponse } from "next/server";
import { QuestionDifficulty, QuestionTemplate } from "@prisma/client";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";

const DIFFICULTIES = Object.values(QuestionDifficulty);
const TEMPLATES = Object.values(QuestionTemplate);
const VISUALS = ["kit", "logo", "silhouette", "stadium"] as const;

/** Bank-wide question stats for the admin questions page. */
export async function GET() {
  try {
    await requireAdmin();

    const [total, published, openReports, byDifficulty, byTemplate, visualRows] =
      await Promise.all([
        prisma.question.count(),
        prisma.question.count({ where: { isPublished: true } }),
        prisma.questionReport.count({ where: { status: "OPEN" } }),
        prisma.question.groupBy({
          by: ["difficulty", "isPublished"],
          _count: { _all: true },
        }),
        prisma.question.groupBy({
          by: ["template", "isPublished"],
          _count: { _all: true },
        }),
        Promise.all(
          VISUALS.map(async (kind) => {
            const where = {
              template: QuestionTemplate.VISUAL_ASSET,
              payload: { path: ["kind"], equals: kind },
            };
            const [count, live] = await Promise.all([
              prisma.question.count({ where }),
              prisma.question.count({ where: { ...where, isPublished: true } }),
            ]);
            return { id: kind, total: count, published: live };
          }),
        ),
      ]);

    const difficulties = DIFFICULTIES.map((id) => {
      const rows = byDifficulty.filter((row) => row.difficulty === id);
      const count = rows.reduce((sum, row) => sum + row._count._all, 0);
      const live = rows
        .filter((row) => row.isPublished)
        .reduce((sum, row) => sum + row._count._all, 0);
      return { id, total: count, published: live };
    });

    const templates = TEMPLATES.map((id) => {
      const rows = byTemplate.filter((row) => row.template === id);
      const count = rows.reduce((sum, row) => sum + row._count._all, 0);
      const live = rows
        .filter((row) => row.isPublished)
        .reduce((sum, row) => sum + row._count._all, 0);
      return { id, total: count, published: live };
    });

    return NextResponse.json(
      {
        ok: true,
        total,
        published,
        draft: total - published,
        openReports,
        difficulties,
        templates,
        visuals: visualRows,
      },
      { headers: { "Cache-Control": "private, max-age=8" } },
    );
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
