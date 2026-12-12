import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { listClubPath, listPlayerClubBadges } from "@/lib/club-path";
import { parseLocale, parseMarket } from "@/lib/content";

/** Club Path catalog + optional signed-in progress / showcase badges. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const market = parseMarket(url.searchParams.get("market"));
  const locale = parseLocale(url.searchParams.get("locale") ?? "fa");
  const user = await getSessionUser();

  const path = await listClubPath({
    userId: user?.id ?? null,
    market,
    locale,
  });

  const showcase = user ? await listPlayerClubBadges(user.id) : [];

  return NextResponse.json({
    ok: true,
    market,
    locale,
    enabled: path.enabled,
    minPool: path.minPool,
    questionCount: path.questionCount,
    maxWrongs: path.maxWrongs,
    khanCount: path.khanCount,
    tiers: path.tiers,
    clubs: path.clubs,
    showcase,
  });
}
