import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isClubRule } from "@/lib/club-path";
import { parseSoloMode, SOLO_MODE_META } from "@/lib/modes";
import { soloModeBest } from "@/lib/solo-record";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/** Personal best for the mode about to start. */
export async function GET(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("solo-record", req, user.id), 40, 60_000);

    const url = new URL(req.url);
    const rawMode = url.searchParams.get("mode");
    const club = url.searchParams.get("club") === "1";
    if (rawMode === "weekly-cup") {
      const best = await soloModeBest(user.id, "weekly-cup-v1");
      return NextResponse.json({ ok: true, mode: "weekly-cup", best });
    }
    const mode = parseSoloMode(rawMode);
    const ruleVersion = club ? "classic-club" : SOLO_MODE_META[mode].ruleVersion;
    const best = club
      ? 0
      : await soloModeBest(user.id, isClubRule(ruleVersion) ? "classic-v1" : ruleVersion);

    return NextResponse.json({ ok: true, mode, best });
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
