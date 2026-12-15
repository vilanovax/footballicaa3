import { NextResponse } from "next/server";
import { assertCronAuth } from "@/lib/cron-auth";
import {
  previousTehranWeekBounds,
  settleWeeklyPodium,
} from "@/lib/weekly-podium";

/**
 * Settle weekly podium coin/fan for the closed Tehran week.
 * Auth: Authorization: Bearer $CRON_SECRET  (or x-cron-secret)
 *
 * Schedule suggestion (Tehran Monday ~00:05):
 *   35 20 * * 0   → Sunday 20:35 UTC ≈ Monday 00:05 IRST
 */
export async function POST(req: Request) {
  try {
    assertCronAuth(req);
    const result = await settleWeeklyPodium();
    return NextResponse.json({
      ok: true,
      ...result,
      previousWeek: previousTehranWeekBounds(),
    });
  } catch (error) {
    const status =
      error && typeof error === "object" && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: Number.isFinite(status) ? status : 500 },
    );
  }
}

/** GET allowed for health pings with the same secret (some cron runners only GET). */
export async function GET(req: Request) {
  return POST(req);
}
