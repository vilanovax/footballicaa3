/** Pure rating → league label (safe for client + server). */

export function leagueFromRating(rating: number) {
  if (rating >= 1800) return "Diamond";
  if (rating >= 1600) return "Platinum";
  if (rating >= 1400) return "Gold";
  if (rating >= 1200) return "Silver";
  if (rating >= 1000) return "Bronze";
  return "Iron";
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
