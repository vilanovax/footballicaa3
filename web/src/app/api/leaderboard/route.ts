import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getLeaderboard, type LeaderboardBoard } from "@/lib/leaderboard";

/** Public classic leaderboard (rating or xp). Viewer rank when logged in. */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const boardParam = url.searchParams.get("board");
    const board: LeaderboardBoard = boardParam === "xp" ? "xp" : "rating";
    const limitRaw = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(limitRaw) ? limitRaw : 20;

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
