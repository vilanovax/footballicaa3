import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { listMissionsForUser } from "@/lib/missions";

/** List daily/weekly missions with current-period progress. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const boards = await listMissionsForUser(user.id);
    const claimable =
      boards.daily.filter((m) => m.done && !m.claimed).length +
      boards.weekly.filter((m) => m.done && !m.claimed).length +
      boards.starter.filter((m) => m.done && !m.claimed).length;

    return NextResponse.json(
      {
        ok: true,
        soloBestScore: user.soloBestScore,
        xp: user.xp,
        level: user.level,
        claimable,
        ...boards,
      },
      { headers: { "Cache-Control": "private, max-age=8, stale-while-revalidate=20" } },
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
