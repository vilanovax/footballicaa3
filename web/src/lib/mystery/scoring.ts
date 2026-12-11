import {
  BASE_SCORES,
  DEFAULT_MIN_CORRECT_SCORE,
  DEFAULT_WRONG_PENALTY,
  MYSTERY_CLUE_COUNT,
} from "./types";

export function baseScoreForClueIndex(cluesRevealed: number): number {
  const idx = Math.min(Math.max(cluesRevealed, 1), MYSTERY_CLUE_COUNT) - 1;
  return BASE_SCORES[idx] ?? 20;
}

/**
 * Correct guess score: base for current clue tier minus wrong-guess penalties.
 * Floor at minimumCorrectScore; failed / reveal = 0.
 */
export function scoreCorrectGuess(opts: {
  cluesRevealed: number;
  wrongGuesses: number;
  wrongPenalty?: number;
  minimumCorrectScore?: number;
}): number {
  const base = baseScoreForClueIndex(opts.cluesRevealed);
  const penalty = opts.wrongPenalty ?? DEFAULT_WRONG_PENALTY;
  const min = opts.minimumCorrectScore ?? DEFAULT_MIN_CORRECT_SCORE;
  return Math.max(min, base - opts.wrongGuesses * penalty);
}

export function potentialScoreNow(opts: {
  cluesRevealed: number;
  wrongGuesses: number;
  wrongPenalty?: number;
  minimumCorrectScore?: number;
}): number {
  return scoreCorrectGuess(opts);
}
