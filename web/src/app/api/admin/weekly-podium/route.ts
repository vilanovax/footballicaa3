import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  listPayoutsForWeek,
  previousTehranWeekBounds,
  settleWeeklyPodium,
  latestSettledWeekKey,
  PODIUM_BOARDS,
} from "@/lib/weekly-podium";

/** Admin: inspect + manually settle previous Tehran week podium. */
export async function GET() {
  try {
    await requireAdmin();
    const prev = previousTehranWeekBounds();
    const latest = await latestSettledWeekKey();
    const weekKey = latest ?? prev.weekKey;
    const payouts = await listPayoutsForWeek(weekKey);
    return NextResponse.json({
      ok: true,
      boards: PODIUM_BOARDS,
      previousWeek: prev,
      latestSettledWeekKey: latest,
      payouts: payouts.map((p) => ({
        weekKey: p.weekKey,
        board: p.board,
        place: p.place,
        userId: p.userId,
        name: p.user.displayName,
        avatarKey: p.user.avatarKey,
        coin: p.coin,
        fan: p.fan,
        score: p.score,
        createdAt: p.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function POST() {
  try {
    await requireAdmin();
    const result = await settleWeeklyPodium();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
