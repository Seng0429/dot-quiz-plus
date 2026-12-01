/**
 * @dotquiz/game-engine
 *
 * Pure functions only: phases, scoring, leaderboard, answer tallies and the results builder.
 * Rule of this package: it never touches the network, a database, a clock or randomness directly.
 * Anything like that is passed in, so every rule is testable without mocks.
 */
export { clamp } from './clamp';
export { advancePhase, describeAdvanceFailure, introDurationMs } from './phases';
export type { AdvanceContext, AdvanceFailure, AdvanceResult, Phase } from './phases';
export { SCORING, applyOutcome, emptyStats, scoreAnswer } from './scoring';
export type { PlayerStats, ScoreInput, ScoreOutcome } from './scoring';
export { rankChange, rankPlayers, topRanked } from './leaderboard';
export type { RankablePlayer, Ranked } from './leaderboard';
export { allAnswered, tallyAnswers } from './tally';
export type { Tally } from './tally';
export { buildSessionResult, summarizeQuestion } from './results';
export type { QuestionSummaryInput, SessionResultInput } from './results';
