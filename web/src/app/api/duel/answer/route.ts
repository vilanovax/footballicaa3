import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { submitDuelAnswer } from "@/lib/duel";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** Submit one answer for the caller's duel seat. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("duel-answer", req, user.id), 120, 60_000);

    const body = (await req.json()) as {
      matchId?: string;
      questionIndex?: number;
      selectedKey?: string;
      timeMs?: number;
    };

    const matchId = body.matchId ?? "";
    const questionIndex = body.questionIndex;
    if (!matchId || questionIndex === undefined || questionIndex < 0) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }

    const result = await submitDuelAnswer({
      matchId,
      userId: user.id,
      questionIndex,
      selectedKey: body.selectedKey ?? "",
      timeMs: typeof body.timeMs === "number" ? body.timeMs : null,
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
      { status: Number.isFinite(status) ? status : 500 },
    );
  }
}
