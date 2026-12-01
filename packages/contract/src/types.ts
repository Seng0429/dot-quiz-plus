import type { OptionLabel } from './limits';

/** One problem found in a file. `path` is for programs, `message` is for people. */
export interface Problem {
  /** e.g. `questions[2].options[1]` */
  path: string;
  /** e.g. `Question 3: answer B is empty.` */
  message: string;
}

// ── Quiz (creator -> host) ───────────────────────────────────────────────

export interface Question {
  text: string;
  /** 2 to 4 answers. The position is the answer's identity: index 0 is A. */
  options: string[];
  /** Index into `options` of the single correct answer. */
  correct: number;
  /** Seconds players have to answer. */
  time: number;
}

export interface Quiz {
  format: 'dotquiz.quiz';
  version: 1;
  title: string;
  description: string;
  questions: Question[];
}

export type QuizValidation =
  | { ok: true; quiz: Quiz; warnings: Problem[] }
  | { ok: false; problems: Problem[] };

// ── Session result (host -> whoever builds reports) ─────────────────────

export interface ResultOption {
  label: OptionLabel;
  text: string;
  /** How many players chose this answer. */
  count: number;
  correct: boolean;
}

export interface ResultQuestion {
  /** 1-based, in the order the question was asked. */
  number: number;
  text: string;
  options: ResultOption[];
  /** Players who did not answer in time. */
  noAnswer: number;
  /** Players who answered correctly, as a percentage of all players (0 to 100, one decimal). */
  correctPercent: number;
  /** Mean time to answer, in milliseconds, among players who answered. `null` if nobody did. */
  averageResponseMs: number | null;
}

export interface ResultLeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  correctAnswers: number;
  bestStreak: number;
}

export interface SessionResult {
  format: 'dotquiz.session-result';
  version: 1;
  game: {
    /** Random id for this session. Deliberately NOT the join PIN (PINs are reused). */
    id: string;
    quizTitle: string;
    /** ISO 8601 */
    startedAt: string;
    /** ISO 8601 */
    endedAt: string;
    playerCount: number;
  };
  questions: ResultQuestion[];
  leaderboard: ResultLeaderboardEntry[];
}

export type SessionResultValidation = { ok: true; result: SessionResult } | { ok: false; problems: Problem[] };
