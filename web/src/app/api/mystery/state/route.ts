import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getMysteryState } from "@/lib/mystery/engine";

export async function GET(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    const matchId = new URL(req.url).searchParams.get("matchId")?.trim();
    if (!matchId) {
      return NextResponse.json({ ok: false, error: "matchId لازم است" }, { status: 400 });
    }
    const result = await getMysteryState({ matchId, userId: user.id });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: status >= 400 && status < 600 ? status : 500 },
    );
  }
}
