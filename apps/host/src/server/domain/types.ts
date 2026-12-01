import type { Phase, PlayerStats, ScoreOutcome } from '@dotquiz/game-engine';
import type { Quiz, ResultQuestion } from '@dotquiz/contract';

/** A player's answer to the question that is running now. Cleared when the next question starts. */
export interface AnswerRecord {
  choice: number;
  /** Server-measured: time between the question opening and this answer arriving. */
  elapsedMs: number;
}

export interface PlayerRecord {
  id: string;
  name: string;
  /** SHA-256 of the player's secret token. The token itself is never stored. */
  tokenHash: string;
  connected: boolean;
  stats: PlayerStats;
  /** What this player earned on the last revealed question (shown on their phone). */
  lastOutcome: ScoreOutcome | null;
}

/**
 * Everything the server knows about one live game. This is what a repository stores
 * (in memory now, in Redis in Phase 5). The quiz in here must never leave the server whole.
 */
export interface GameRecord {
  /** Long random id. Used inside the server and in the results file. */
  id: string;
  /** Short code players type. Gives player access only, nothing else. */
  pin: string;
  quiz: Quiz;
  /** SHA-256 of the host's secret token. */
  hostTokenHash: string;
  phase: Phase;
  /** -1 while in the lobby. */
  questionIndex: number;
  phaseStartedAt: number;
  /** When the server moves on by itself (intro and question). Null when it waits for the host. */
  phaseEndsAt: number | null;
  /** When true nobody new can join. */
  locked: boolean;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  players: Record<string, PlayerRecord>;
  /** Answers to the current question, by player id. */
  answers: Record<string, AnswerRecord>;
  /** Rank of each player before the current question was scored, to show who moved. */
  previousRanks: Record<string, number>;
  /** One summary per finished question, in order. Becomes `questions` in the results file. */
  summaries: ResultQuestion[];
}
