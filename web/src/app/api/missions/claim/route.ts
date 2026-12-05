import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { claimAllReady, claimMission } from "@/lib/missions";

/** Claim one mission (`missionId`) or all ready (`all: true`). */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      missionId?: string;
      all?: boolean;
    };

    if (body.all) {
      const result = await claimAllReady(user.id);
      return NextResponse.json({ ok: true, ...result });
    }

    const missionId = body.missionId ?? "";
    if (!missionId) {
      return NextResponse.json({ ok: false, error: "missionId لازم است" }, { status: 400 });
    }

    const result = await claimMission({ userId: user.id, missionId });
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
