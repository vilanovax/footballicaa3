import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { startWeeklyCupAttempt } from "@/lib/weekly-cup";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** Start a 10Q solo attempt for this week's featured category. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("weekly-cup-start", req, user.id), 12, 60_000);

    const started = await startWeeklyCupAttempt({ userId: user.id });
    return NextResponse.json({ ok: true, ...started });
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
