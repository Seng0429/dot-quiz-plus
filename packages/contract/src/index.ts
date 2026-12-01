/**
 * @dotquiz/contract
 *
 * The only thing the creator and the host agree on:
 *   - the quiz file format (creator -> host)
 *   - the session result format (host -> anything that builds reports)
 * plus the validators for both. Pure TypeScript: no framework, no network, no I/O.
 */
export { QUIZ_FORMAT_ID, QUIZ_FORMAT_VERSION, RESULTS_FORMAT_ID, RESULTS_FORMAT_VERSION } from './formats';
export { LIMITS, OPTION_LABELS } from './limits';
export type { OptionLabel } from './limits';
export { validateQuiz, parseQuizJson } from './validateQuiz';
export { validateSessionResult } from './validateSessionResult';
export type {
  Problem,
  Question,
  Quiz,
  QuizValidation,
  ResultLeaderboardEntry,
  ResultOption,
  ResultQuestion,
  SessionResult,
  SessionResultValidation,
} from './types';
