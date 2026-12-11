import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { submitMysteryGuess } from "@/lib/mystery/engine";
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
    rateLimitOrThrow(userOrIpKey("mystery-guess", req, user.id), 40, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      matchId?: string;
      footballerId?: string;
    };
    if (!body.matchId?.trim() || !body.footballerId?.trim()) {
      return NextResponse.json(
        { ok: false, error: "matchId و footballerId لازم است" },
        { status: 400 },
      );
    }

    const result = await submitMysteryGuess({
      matchId: body.matchId.trim(),
      userId: user.id,
      footballerId: body.footballerId.trim(),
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
