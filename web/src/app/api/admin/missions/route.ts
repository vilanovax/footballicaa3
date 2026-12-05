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

export async function GET() {
  try {
    await requireAdmin();
    const rows = await prisma.missionDefinition.findMany({
      orderBy: [{ period: "asc" }, { code: "asc" }],
    });

    const dailyKey = periodKeyFor("daily");
    const weeklyKey = periodKeyFor("weekly");
    const periodKeys = [dailyKey, weeklyKey];

    const progressRows = await prisma.userMission.findMany({
      where: { periodKey: { in: periodKeys } },
      select: {
        missionId: true,
        periodKey: true,
        progress: true,
        completed: true,
        claimed: true,
      },
    });

    const byMission = new Map<string, typeof progressRows>();
    for (const row of progressRows) {
      const list = byMission.get(row.missionId) ?? [];
      list.push(row);
      byMission.set(row.missionId, list);
    }

    const missions = rows.map((m) => {
      const currentKey = m.period === "weekly" ? weeklyKey : dailyKey;
      const current = (byMission.get(m.id) ?? []).filter((r) => r.periodKey === currentKey);
      const started = current.length;
      const completed = current.filter((r) => r.completed || r.progress >= m.target).length;
      const claimed = current.filter((r) => r.claimed).length;
      const inProgress = current.filter(
        (r) => !r.claimed && !r.completed && r.progress > 0 && r.progress < m.target,
      ).length;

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

    return NextResponse.json({ ok: true, missions, summary });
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
