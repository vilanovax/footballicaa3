import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDailyStatus } from "@/lib/daily";

/** Today's Daily Challenge status (Phase 08). */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    const daily = await getDailyStatus(user.id);
    return NextResponse.json({ ok: true, ...daily });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
