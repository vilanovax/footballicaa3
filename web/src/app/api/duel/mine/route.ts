import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { listMyDuels } from "@/lib/duel";

/** Active duels for the play hub (your-turn / waiting). */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const data = await listMyDuels(user.id);
    return NextResponse.json(
      { ok: true, ...data },
      { headers: { "Cache-Control": "private, max-age=5, stale-while-revalidate=15" } },
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
