import { NextResponse } from "next/server";
import { getSessionUser, invalidateSessionCache } from "@/lib/auth";
import {
  claimComeback,
  claimDailyCheckIn,
  getRetentionStatus,
} from "@/lib/retention";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** GET — sync streak + return retention status for Home. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    const retention = await getRetentionStatus(user.id);
    return NextResponse.json({ ok: true, ...retention });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}

/**
 * POST body: { action: "checkin" | "comeback" }
 * Claims daily login reward or comeback loot.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("retention", req, user.id), 20, 60_000);

    const body = (await req.json().catch(() => ({}))) as { action?: string };
    const action = body.action ?? "checkin";

    if (action === "comeback") {
      const result = await claimComeback(user.id);
      invalidateSessionCache();
      return NextResponse.json({
        ok: true,
        kind: "comeback",
        reward: result.reward,
        gapDays: result.gapDays,
      });
    }

    if (action === "checkin") {
      const result = await claimDailyCheckIn(user.id);
      invalidateSessionCache();
      return NextResponse.json({
        ok: true,
        kind: "checkin",
        reward: result.reward,
        streak: result.streak,
        streakBest: result.streakBest,
      });
    }

    return NextResponse.json({ ok: false, error: "اکشن نامعتبر" }, { status: 400 });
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
