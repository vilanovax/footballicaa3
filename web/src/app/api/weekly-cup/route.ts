import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getWeeklyCupStatus } from "@/lib/weekly-cup";

/** Current Tehran-week category cup + leaderboard. */
export async function GET() {
  try {
    const user = await getSessionUser();
    const status = await getWeeklyCupStatus({ userId: user?.id ?? null });
    return NextResponse.json({ ok: true, ...status });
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
