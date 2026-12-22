import { NextResponse } from "next/server";
import { listActiveFavoriteTeams } from "@/lib/favorite-teams";

export async function GET() {
  try {
    const teams = await listActiveFavoriteTeams();
    return NextResponse.json(
      { ok: true, teams },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "بارگذاری تیم‌ها ناموفق" }, { status: 500 });
  }
}
