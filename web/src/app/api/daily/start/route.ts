import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isAdminPhone } from "@/lib/admin";
import { startDailyChallenge } from "@/lib/daily";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** Start or resume today's Daily Challenge (1 attempt / Tehran day). */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("daily-start", req, user.id), 8, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      forceMode?: string;
      resetAttempt?: boolean;
    };

    const admin = isAdminPhone(user.phone);
    const forceMystery = admin && body.forceMode === "mystery";
    const resetAttempt = admin && body.resetAttempt === true;

    const started = await startDailyChallenge(user.id, {
      forceMode: forceMystery ? "mystery" : undefined,
      resetAttempt,
    });

    return NextResponse.json({
      ok: true,
      mode: "daily",
      resumed: started.resumed,
      dayKey: started.dayKey,
      matchId: started.matchId,
      playPath: started.playPath ?? started.rotation.playPath ?? null,
      rotation: {
        mode: started.rotation.mode,
        template: started.rotation.template,
        titleFa: started.rotation.titleFa,
        titleEn: started.rotation.titleEn,
        blurbFa: started.rotation.blurbFa,
        categorySlug: started.rotation.categorySlug ?? null,
      },
      questionCount: started.questionCount,
      secondsPerQuestion: started.secondsPerQuestion,
      nextIndex: started.nextIndex,
      score: started.score,
      questions: started.questions,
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
