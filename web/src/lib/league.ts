/** Pure rating → league label (safe for client + server). */

export function leagueFromRating(rating: number) {
  if (rating >= 1800) return "Diamond";
  if (rating >= 1600) return "Platinum";
  if (rating >= 1400) return "Gold";
  if (rating >= 1200) return "Silver";
  if (rating >= 1000) return "Bronze";
  return "Iron";
}
