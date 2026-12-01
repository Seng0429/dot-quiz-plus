import { clamp } from './clamp';

/**
 * Scoring rules, in one place:
 *
 *  - A correct answer earns between 500 and 1000 points: 1000 for an instant answer, falling in a straight
 *    line to 500 at the last second.
 *  - Each correct answer in a row after the first adds a streak bonus of 100, up to +500.
 *  - A wrong or missing answer earns 0 and resets the streak.
 *
 * The server measures time. Phones never tell us how fast they were.
 */
export const SCORING = {
  maxPoints: 1000,
  /** Fraction of the maximum still earned by a correct answer given at the very end. */
  minFraction: 0.5,
  streakBonus: 100,
  streakBonusCap: 5,
} as const;

export interface ScoreInput {
  correct: boolean;
  /** Time from the question opening to the answer, in milliseconds. Ignored when the answer is wrong. */
  elapsedMs: number;
  /** The question's full time limit, in milliseconds. */
  totalMs: number;
  /** The player's streak before this question. */
  streakBefore: number;
}

export interface ScoreOutcome {
  correct: boolean;
  /** Points for speed. */
  base: number;
  /** Points for the streak. */
  bonus: number;
  /** base + bonus */
  points: number;
  /** The player's streak after this question. */
  streak: number;
}

export function scoreAnswer({ correct, elapsedMs, totalMs, streakBefore }: ScoreInput): ScoreOutcome {
  if (!(totalMs > 0)) throw new RangeError(`scoreAnswer: totalMs must be greater than 0 (got ${totalMs})`);
  if (!Number.isInteger(streakBefore) || streakBefore < 0) {
    throw new RangeError(`scoreAnswer: streakBefore must be a whole number, 0 or more (got ${streakBefore})`);
  }

  if (!correct) return { correct: false, base: 0, bonus: 0, points: 0, streak: 0 };

  const elapsed = clamp(elapsedMs, 0, totalMs);
  const base = Math.round(SCORING.maxPoints * (1 - (elapsed / totalMs) * (1 - SCORING.minFraction)));
  const streak = streakBefore + 1;
  const bonus = Math.min(streak - 1, SCORING.streakBonusCap) * SCORING.streakBonus;
  return { correct: true, base, bonus, points: base + bonus, streak };
}

export interface PlayerStats {
  score: number;
  streak: number;
  bestStreak: number;
  correctAnswers: number;
}

export function emptyStats(): PlayerStats {
  return { score: 0, streak: 0, bestStreak: 0, correctAnswers: 0 };
}

/** Add one question's outcome to a player's running totals. Returns a new object; the input is not changed. */
export function applyOutcome(stats: PlayerStats, outcome: ScoreOutcome): PlayerStats {
  return {
    score: stats.score + outcome.points,
    streak: outcome.streak,
    bestStreak: Math.max(stats.bestStreak, outcome.streak),
    correctAnswers: stats.correctAnswers + (outcome.correct ? 1 : 0),
  };
}
