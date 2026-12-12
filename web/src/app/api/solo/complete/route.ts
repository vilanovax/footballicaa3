import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { finishSoloMatch } from "@/lib/solo-finish";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/**
 * Early-complete a Solo match (Speed timer / Survival lives exhausted).
 * Idempotent if already completed.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("solo-complete", req, user.id), 30, 60_000);

    const body = (await req.json().catch(() => ({}))) as { matchId?: string };
    const matchId = body.matchId ?? "";
    if (!matchId) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }

    const result = await finishSoloMatch({ userId: user.id, matchId });

    return NextResponse.json({
      ok: true,
      alreadyDone: result.alreadyDone,
      score: result.score,
      correctCount: result.correctCount,
      wrongCount: result.wrongCount,
      rewards: result.rewards,
      record: result.record,
      missionsTouched: result.missionsTouched,
      clubPath: result.clubPath,
      done: true,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
