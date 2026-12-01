import {
  OPTION_LABELS,
  RESULTS_FORMAT_ID,
  RESULTS_FORMAT_VERSION,
  type Question,
  type ResultQuestion,
  type SessionResult,
} from '@dotquiz/contract';
import { rankPlayers } from './leaderboard';
import type { PlayerStats } from './scoring';

const roundTo1Decimal = (value: number) => Math.round(value * 10) / 10;

export interface QuestionSummaryInput {
  /** 1-based position in the game. */
  number: number;
  question: Question;
  /** counts[i] = players who chose option i (from `tallyAnswers`). */
  counts: readonly number[];
  noAnswer: number;
  /** Time to answer for each player who answered, in milliseconds. */
  responseTimesMs: readonly number[];
  playerCount: number;
}

/** One question's line in the results file. */
export function summarizeQuestion({ number, question, counts, noAnswer, responseTimesMs, playerCount }: QuestionSummaryInput): ResultQuestion {
  if (counts.length !== question.options.length) {
    throw new RangeError(`summarizeQuestion: ${counts.length} counts for ${question.options.length} options`);
  }
  const correctCount = counts[question.correct] ?? 0;
  const total = responseTimesMs.reduce((sum, ms) => sum + ms, 0);

  return {
    number,
    text: question.text,
    options: question.options.map((text, index) => ({
      label: OPTION_LABELS[index] as (typeof OPTION_LABELS)[number],
      text,
      count: counts[index] ?? 0,
      correct: index === question.correct,
    })),
    noAnswer,
    correctPercent: playerCount === 0 ? 0 : roundTo1Decimal((correctCount / playerCount) * 100),
    averageResponseMs: responseTimesMs.length === 0 ? null : Math.round(total / responseTimesMs.length),
  };
}

export interface SessionResultInput {
  /** A random id for this session. Do not use the join PIN. */
  gameId: string;
  quizTitle: string;
  /** Epoch milliseconds. */
  startedAt: number;
  endedAt: number;
  questions: readonly ResultQuestion[];
  players: readonly { id: string; name: string; stats: PlayerStats }[];
}

/** Assemble the results file from what the game recorded. The final leaderboard keeps every player. */
export function buildSessionResult(input: SessionResultInput): SessionResult {
  const ranked = rankPlayers(input.players.map((player) => ({ id: player.id, name: player.name, score: player.stats.score, stats: player.stats })));

  return {
    format: RESULTS_FORMAT_ID,
    version: RESULTS_FORMAT_VERSION,
    game: {
      id: input.gameId,
      quizTitle: input.quizTitle,
      startedAt: new Date(input.startedAt).toISOString(),
      endedAt: new Date(input.endedAt).toISOString(),
      playerCount: input.players.length,
    },
    questions: [...input.questions],
    leaderboard: ranked.map((entry) => ({
      rank: entry.rank,
      name: entry.name,
      score: entry.score,
      correctAnswers: entry.stats.correctAnswers,
      bestStreak: entry.stats.bestStreak,
    })),
  };
}
