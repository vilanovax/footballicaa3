/** Pure rating → league label (safe for client + server). */

export const LEAGUE_THRESHOLDS = [
  { league: "Iron", min: 0 },
  { league: "Bronze", min: 1000 },
  { league: "Silver", min: 1200 },
  { league: "Gold", min: 1400 },
  { league: "Platinum", min: 1600 },
  { league: "Diamond", min: 1800 },
] as const;

export type LeagueName = (typeof LEAGUE_THRESHOLDS)[number]["league"];

export function leagueFromRating(rating: number): LeagueName {
  if (rating >= 1800) return "Diamond";
  if (rating >= 1600) return "Platinum";
  if (rating >= 1400) return "Gold";
  if (rating >= 1200) return "Silver";
  if (rating >= 1000) return "Bronze";
  return "Iron";
}

/** Points needed to reach the next league tier. Null at Diamond. */
export function nextLeagueGap(rating: number): {
  current: LeagueName;
  next: LeagueName;
  threshold: number;
  need: number;
  /** 0–100 progress within the current → next band. */
  pct: number;
} | null {
  const current = leagueFromRating(rating);
  const idx = LEAGUE_THRESHOLDS.findIndex((t) => t.league === current);
  const next = LEAGUE_THRESHOLDS[idx + 1];
  if (!next) return null;
  const floor = LEAGUE_THRESHOLDS[idx]?.min ?? 0;
  const span = Math.max(1, next.min - floor);
  return {
    current,
    next: next.league,
    threshold: next.min,
    need: Math.max(0, next.min - rating),
    pct: Math.min(100, Math.max(0, Math.round(((rating - floor) / span) * 100))),
  };
}

/** Persian label for HUD / profile — keep English code for ranking math if needed. */
export function leagueLabelFa(leagueOrRating: string | number) {
  const league =
    typeof leagueOrRating === "number"
      ? leagueFromRating(leagueOrRating)
      : leagueOrRating.trim();
  switch (league) {
    case "Diamond":
      return "الماس";
    case "Platinum":
      return "پلاتین";
    case "Gold":
    case "Gold II":
    case "Gold III":
      return "طلایی";
    case "Silver":
      return "نقره‌ای";
    case "Bronze":
      return "برنزی";
    case "Iron":
      return "آهنی";
    default:
      return league || "—";
  }
}
