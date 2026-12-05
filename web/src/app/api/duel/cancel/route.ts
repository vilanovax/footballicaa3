import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { declineOrCancelDuel } from "@/lib/duel";

/** Host cancel or guest decline an active invite/match. */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      matchId?: string;
      action?: "DECLINE" | "CANCEL";
    };
    const matchId = body.matchId ?? "";
    const action = body.action === "DECLINE" ? "DECLINE" : "CANCEL";
    if (!matchId) {
      return NextResponse.json({ ok: false, error: "matchId لازم است" }, { status: 400 });
    }

    const result = await declineOrCancelDuel({
      matchId,
      userId: user.id,
      action,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error
      ? Number((error as { status: number }).status)
      : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: Number.isFinite(status) ? status : 500 },
    );
  }
}
