import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { resumeSoloMatch } from "@/lib/solo-resume";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/** Resume an unfinished solo match after refresh. */
export async function GET(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("solo-resume", req, user.id), 30, 60_000);

    const matchId = new URL(req.url).searchParams.get("matchId")?.trim() ?? "";
    if (!matchId) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }

    const resumed = await resumeSoloMatch({ userId: user.id, matchId });
    return NextResponse.json({ ok: true, ...resumed });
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
