import type { Phase, ScoreOutcome } from '@dotquiz/game-engine';

/**
 * What the server sends to browsers (event `state`) and what the browser keeps in its store.
 * Types only, so the server and the client agree without importing each other's code.
 */

export interface QuestionView {
  /** 1-based */
  number: number;
  total: number;
  text: string;
  options: string[];
  timeSeconds: number;
}

export interface LeaderboardRow {
  id: string;
  rank: number;
  name: string;
  score: number;
  /** Positive: moved up since the previous question. Null: nothing to compare with. */
  change: number | null;
  connected: boolean;
}

export interface RevealView {
  correct: number;
  counts: number[];
  noAnswer: number;
}

export interface HostView {
  role: 'host';
  pin: string;
  phase: Phase;
  locked: boolean;
  quizTitle: string;
  question: QuestionView | null;
  /**
   * Milliseconds left in this phase, measured by the server when it built this view. Clients count down
   * from the moment they received it, so a phone with a wrong clock still shows the right time.
   */
  remainingMs: number | null;
  answeredCount: number;
  players: { id: string; name: string; connected: boolean; answered: boolean }[];
  reveal: RevealView | null;
  /** Shown after each question and at the end. */
  leaderboard: LeaderboardRow[];
}

export interface PlayerView {
  role: 'player';
  /** This player's own id, to find themselves in the leaderboard. */
  id: string;
  phase: Phase;
  name: string;
  playerCount: number;
  question: Pick<QuestionView, 'number' | 'total' | 'text' | 'options' | 'timeSeconds'> | null;
  /**
   * Milliseconds left in this phase, measured by the server when it built this view. Clients count down
   * from the moment they received it, so a phone with a wrong clock still shows the right time.
   */
  remainingMs: number | null;
  /** True once this player's answer is in. */
  answered: boolean;
  /** Available from the reveal on. Contains the answer key, so never sent earlier. */
  reveal: (RevealView & { outcome: ScoreOutcome | null; yourChoice: number | null }) | null;
  score: number;
  rank: number | null;
  /** The top of the leaderboard plus this player, on the scoreboard and at the end. */
  leaderboard: LeaderboardRow[];
}
