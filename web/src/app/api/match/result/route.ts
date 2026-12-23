import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadMatchResult } from "@/lib/match-result";
import { rateLimitOrThrow, userOrIpKey } from "@/lib/security";

/** Canonical score and loot for the signed-in participant. */
export async function GET(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("match-result", req, user.id), 60, 60_000);

    const matchId = new URL(req.url).searchParams.get("matchId")?.trim() ?? "";
    if (!matchId) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }

    const result = await loadMatchResult({ userId: user.id, matchId });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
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
