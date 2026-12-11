import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { advanceMysteryPuzzle } from "@/lib/mystery/engine";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("mystery-advance", req, user.id), 30, 60_000);

    const body = (await req.json().catch(() => ({}))) as { matchId?: string };
    if (!body.matchId?.trim()) {
      return NextResponse.json({ ok: false, error: "matchId لازم است" }, { status: 400 });
    }

    const result = await advanceMysteryPuzzle({
      matchId: body.matchId.trim(),
      userId: user.id,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: status >= 400 && status < 600 ? status : 500 },
    );
  }
}
