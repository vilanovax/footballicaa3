import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { ACTIVE_DUEL_STATUSES } from "@/lib/duel";
import { getAdminModeInventory } from "@/lib/content-hub";

export async function GET() {
  try {
    await requireAdmin();
    const [
      users,
      questions,
      published,
      categories,
      activeDuels,
      missions,
      waitingDuels,
      openReports,
      inventory,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.question.count(),
      prisma.question.count({ where: { isPublished: true } }),
      prisma.category.count({ where: { isActive: true } }),
      prisma.match.count({
        where: {
          kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
          status: { in: [...ACTIVE_DUEL_STATUSES] },
        },
      }),
      prisma.missionDefinition.count({ where: { isActive: true } }),
      prisma.match.count({ where: { status: "WAITING" } }),
      prisma.questionReport.count({ where: { status: "OPEN" } }),
      getAdminModeInventory(),
    ]);

    return NextResponse.json(
      {
        ok: true,
        stats: {
          users,
          questions,
          published,
          draft: questions - published,
          categories,
          activeDuels,
          waitingDuels,
          missions,
          openReports,
        },
        modes: inventory.modes,
        sharedClassic: inventory.sharedClassic,
      },
      { headers: { "Cache-Control": "private, max-age=8" } },
    );
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
