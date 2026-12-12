import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { finishSoloMatch } from "@/lib/solo-finish";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";
import {
  parseLifelineKind,
  useEliminateLifeline,
  useSkipLifeline,
} from "@/lib/shop-lifelines";

/**
 * Use a lifeline in an active Solo match.
 * Body: { matchId, questionIndex, kind: "skip"|"eliminate" }
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("solo-lifeline", req, user.id), 40, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      matchId?: string;
      questionIndex?: number;
      kind?: unknown;
    };
    const matchId = body.matchId ?? "";
    const questionIndex = body.questionIndex;
    const kind = parseLifelineKind(body.kind);

    if (!matchId || questionIndex === undefined || questionIndex < 0) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }
    if (kind !== "skip" && kind !== "eliminate") {
      return NextResponse.json(
        { ok: false, error: "این کارت در حین بازی قابل استفاده نیست" },
        { status: 400 },
      );
    }

    if (kind === "eliminate") {
      const result = await useEliminateLifeline({
        userId: user.id,
        matchId,
        questionIndex,
      });
      return NextResponse.json({
        ok: true,
        kind,
        hiddenKeys: result.hiddenKeys,
        remaining: result.remaining,
      });
    }

    const skipped = await useSkipLifeline({
      userId: user.id,
      matchId,
      questionIndex,
    });

    if (skipped.lastQuestion) {
      void finishSoloMatch({ userId: user.id, matchId }).catch((err) => {
        console.error("[solo/lifeline] finishSoloMatch", matchId, err);
      });
    }

    return NextResponse.json({
      ok: true,
      kind,
      remaining: skipped.remaining,
      score: skipped.score,
      done: skipped.done,
      finishing: skipped.lastQuestion,
      isCorrect: false,
      selectedKey: "SKIP",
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
