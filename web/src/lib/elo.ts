/** Classic Elo for Ranked Duel (Ship). K from GameConfig; provisional via lib/balance. */

export const ELO_K = 32;
export const ELO_DEFAULT = 1000;

export type EloOutcome = 0 | 0.5 | 1;

export function outcomeFromScores(scoreA: number, scoreB: number): EloOutcome {
  if (scoreA > scoreB) return 1;
  if (scoreA < scoreB) return 0;
  return 0.5;
}

export function expectedScore(ratingSelf: number, ratingOpponent: number) {
  return 1 / (1 + 10 ** ((ratingOpponent - ratingSelf) / 400));
}

export function eloDelta(
  ratingSelf: number,
  ratingOpponent: number,
  outcome: EloOutcome,
  k: number = ELO_K,
) {
  const expected = expectedScore(ratingSelf, ratingOpponent);
  return Math.round(k * (outcome - expected));
}

export function applyEloPair(opts: {
  ratingA: number;
  ratingB: number;
  scoreA: number;
  scoreB: number;
  k?: number;
}) {
  const k = opts.k ?? ELO_K;
  const outcomeA = outcomeFromScores(opts.scoreA, opts.scoreB);
  const deltaA = eloDelta(opts.ratingA, opts.ratingB, outcomeA, k);
  const deltaB = eloDelta(opts.ratingB, opts.ratingA, (1 - outcomeA) as EloOutcome, k);
  return {
    outcomeA,
    deltaA,
    deltaB,
    afterA: opts.ratingA + deltaA,
    afterB: opts.ratingB + deltaB,
  };
}
