import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { periodKeyFor } from "@/lib/missions";

type MissionStats = {
  periodKey: string;
  started: number;
  inProgress: number;
  completed: number;
  claimed: number;
  completionRate: number;
  claimRate: number;
};

type AggRow = {
  missionId: string;
  started: number;
  claimed: number;
  completed: number;
  inProgress: number;
};

export async function GET() {
  try {
    await requireAdmin();
    const dailyKey = periodKeyFor("daily");
    const weeklyKey = periodKeyFor("weekly");

    const [rows, agg] = await Promise.all([
      prisma.missionDefinition.findMany({
        orderBy: [{ period: "asc" }, { code: "asc" }],
      }),
      // Aggregate in DB instead of loading every UserMission row into Node.
      prisma.$queryRaw<AggRow[]>`
        SELECT
          um."missionId" AS "missionId",
          COUNT(*)::int AS started,
          COUNT(*) FILTER (WHERE um.claimed)::int AS claimed,
          COUNT(*) FILTER (
            WHERE um.completed OR um.progress >= md.target
          )::int AS completed,
          COUNT(*) FILTER (
            WHERE NOT um.claimed
              AND NOT um.completed
              AND um.progress > 0
              AND um.progress < md.target
          )::int AS "inProgress"
        FROM "UserMission" um
        INNER JOIN "MissionDefinition" md ON md.id = um."missionId"
        WHERE (
          (md.period = 'daily' AND um."periodKey" = ${dailyKey})
          OR (md.period = 'weekly' AND um."periodKey" = ${weeklyKey})
        )
        GROUP BY um."missionId"
      `,
    ]);

    const aggById = new Map(agg.map((r) => [r.missionId, r]));

    const missions = rows.map((m) => {
      const currentKey = m.period === "weekly" ? weeklyKey : dailyKey;
      const a = aggById.get(m.id);
      const started = a?.started ?? 0;
      const completed = a?.completed ?? 0;
      const claimed = a?.claimed ?? 0;
      const inProgress = a?.inProgress ?? 0;
      const stats: MissionStats = {
        periodKey: currentKey,
        started,
        inProgress,
        completed,
        claimed,
        completionRate: started ? Math.round((completed / started) * 100) : 0,
        claimRate: completed ? Math.round((claimed / completed) * 100) : 0,
      };
      return { ...m, stats };
    });

    const summary = {
      total: missions.length,
      active: missions.filter((m) => m.isActive).length,
      inactive: missions.filter((m) => !m.isActive).length,
      daily: missions.filter((m) => m.period === "daily").length,
      weekly: missions.filter((m) => m.period === "weekly").length,
      periodKeys: { daily: dailyKey, weekly: weeklyKey },
      started: missions.reduce((s, m) => s + m.stats.started, 0),
      completed: missions.reduce((s, m) => s + m.stats.completed, 0),
      claimed: missions.reduce((s, m) => s + m.stats.claimed, 0),
      rewardsPaid: {
        xp: missions.reduce((s, m) => s + m.stats.claimed * m.xpReward, 0),
        coin: missions.reduce((s, m) => s + m.stats.claimed * m.coinReward, 0),
        money: missions.reduce((s, m) => s + m.stats.claimed * m.moneyReward, 0),
      },
    };

    return NextResponse.json(
      { ok: true, missions, summary },
      {
        headers: {
          "Cache-Control": "private, max-age=5",
        },
      },
    );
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
      titleFa?: string;
      target?: number;
      xpReward?: number;
      coinReward?: number;
      moneyReward?: number;
      isActive?: boolean;
      metricValue?: number;
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }
    const row = await prisma.missionDefinition.update({
      where: { id: body.id },
      data: {
        ...(typeof body.titleFa === "string" ? { titleFa: body.titleFa.trim() } : {}),
        ...(typeof body.target === "number" ? { target: Math.max(1, Math.floor(body.target)) } : {}),
        ...(typeof body.xpReward === "number"
          ? { xpReward: Math.max(0, Math.floor(body.xpReward)) }
          : {}),
        ...(typeof body.coinReward === "number"
          ? { coinReward: Math.max(0, Math.floor(body.coinReward)) }
          : {}),
        ...(typeof body.moneyReward === "number"
          ? { moneyReward: Math.max(0, Math.floor(body.moneyReward)) }
          : {}),
        ...(typeof body.metricValue === "number"
          ? { metricValue: Math.max(0, Math.floor(body.metricValue)) }
          : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      },
    });
    return NextResponse.json({ ok: true, mission: row });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
