import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { acceptDuelInvite, joinDuelByInviteCode } from "@/lib/duel";

/** Accept after host finished (WAITING). Supports matchId or short inviteCode. */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      matchId?: string;
      inviteCode?: string;
      code?: string;
    };
    const code = (body.inviteCode ?? body.code ?? "").trim();
    const matchId = (body.matchId ?? "").trim();

    if (!code && !matchId) {
      return NextResponse.json({ ok: false, error: "کد دعوت یا matchId لازم است" }, { status: 400 });
    }

    const result = code
      ? await joinDuelByInviteCode({
          code,
          guestUserId: user.id,
          guestLevel: user.level,
        })
      : await acceptDuelInvite({
          matchId,
          guestUserId: user.id,
          guestLevel: user.level,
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
