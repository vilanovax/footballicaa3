import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { fillFriendlyBot } from "@/lib/duel";

/** Friendly/tactical host: fill empty seat with a bot (tactical continues rounds). */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { matchId?: string };
    const matchId = body.matchId ?? "";
    if (!matchId) {
      return NextResponse.json({ ok: false, error: "matchId لازم است" }, { status: 400 });
    }

    const result = await fillFriendlyBot({
      matchId,
      hostUserId: user.id,
    });

    return NextResponse.json({ ok: true, ...result });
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
