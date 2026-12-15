import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getLeaderboard, parseLeaderboardBoard } from "@/lib/leaderboard";
import { scheduleWeeklyPodiumSettle } from "@/lib/weekly-podium";

/** Public leaderboards: rating | xp | higher | higher-week | speed/streak/penalty-week. */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const board = parseLeaderboardBoard(url.searchParams.get("board"));
    const limitRaw = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(limitRaw) ? limitRaw : 20;

    // Lazy settle closed Tehran week (throttled, idempotent).
    scheduleWeeklyPodiumSettle();

    const user = await getSessionUser().catch(() => null);
    const data = await getLeaderboard({
      board,
      limit,
      viewerId: user?.id ?? null,
    });

    return NextResponse.json(
      { ok: true, ...data },
      { headers: { "Cache-Control": "private, max-age=15, stale-while-revalidate=45" } },
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
