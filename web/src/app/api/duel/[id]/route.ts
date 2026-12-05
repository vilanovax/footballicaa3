import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDuelPlayState } from "@/lib/duel";

/** Read duel play state for a participant (scores redacted until COMPLETED). */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const { id } = await ctx.params;
    const state = await getDuelPlayState({ matchId: id, userId: user.id });
    return NextResponse.json({ ok: true, ...state });
  } catch (error) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: Number.isFinite(status) ? status : 500 },
    );
  }
}
