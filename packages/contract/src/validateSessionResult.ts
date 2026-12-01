import { RESULTS_FORMAT_ID, RESULTS_FORMAT_VERSION } from './formats';
import { OPTION_LABELS } from './limits';
import { isPlainObject } from './text';
import type { Problem, SessionResult, SessionResultValidation } from './types';

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string';
const isIsoDate = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));

/**
 * Check a results file. The host builds these, and tests run every export through this function,
 * so the format cannot drift away from what report tools will expect to read.
 */
export function validateSessionResult(input: unknown): SessionResultValidation {
  const problems: Problem[] = [];
  const add = (path: string, message: string) => {
    if (problems.length < 50) problems.push({ path, message });
  };

  if (!isPlainObject(input)) {
    return { ok: false, problems: [{ path: '', message: 'The results file must contain one JSON object.' }] };
  }
  if (input.format !== RESULTS_FORMAT_ID) add('format', `Expected format "${RESULTS_FORMAT_ID}".`);
  if (input.version !== RESULTS_FORMAT_VERSION) add('version', `Unsupported version. Expected ${RESULTS_FORMAT_VERSION}.`);

  const game = input.game;
  if (!isPlainObject(game)) {
    add('game', '"game" must be an object.');
  } else {
    if (!isText(game.id) || game.id.length === 0) add('game.id', 'game.id must be a non-empty text.');
    if (!isText(game.quizTitle)) add('game.quizTitle', 'game.quizTitle must be text.');
    if (!isIsoDate(game.startedAt)) add('game.startedAt', 'game.startedAt must be an ISO 8601 date.');
    if (!isIsoDate(game.endedAt)) add('game.endedAt', 'game.endedAt must be an ISO 8601 date.');
    if (isIsoDate(game.startedAt) && isIsoDate(game.endedAt) && Date.parse(game.endedAt) < Date.parse(game.startedAt)) {
      add('game.endedAt', 'game.endedAt is before game.startedAt.');
    }
    if (!isCount(game.playerCount)) add('game.playerCount', 'game.playerCount must be a whole number, 0 or more.');
  }

  if (!Array.isArray(input.questions)) {
    add('questions', '"questions" must be a list.');
  } else {
    input.questions.forEach((raw, index) => {
      const at = `questions[${index}]`;
      if (!isPlainObject(raw)) return add(at, `Question ${index + 1} must be an object.`);
      if (raw.number !== index + 1) add(`${at}.number`, `Question ${index + 1} must have number ${index + 1}.`);
      if (!isText(raw.text)) add(`${at}.text`, `Question ${index + 1}: text must be text.`);
      if (!isCount(raw.noAnswer)) add(`${at}.noAnswer`, `Question ${index + 1}: noAnswer must be a whole number, 0 or more.`);
      if (typeof raw.correctPercent !== 'number' || raw.correctPercent < 0 || raw.correctPercent > 100) {
        add(`${at}.correctPercent`, `Question ${index + 1}: correctPercent must be between 0 and 100.`);
      }
      if (raw.averageResponseMs !== null && (typeof raw.averageResponseMs !== 'number' || raw.averageResponseMs < 0)) {
        add(`${at}.averageResponseMs`, `Question ${index + 1}: averageResponseMs must be a number, 0 or more, or null.`);
      }
      if (!Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > OPTION_LABELS.length) {
        return add(`${at}.options`, `Question ${index + 1}: options must be a list of 2 to ${OPTION_LABELS.length}.`);
      }
      let correctCount = 0;
      raw.options.forEach((option: unknown, optionIndex: number) => {
        const optionAt = `${at}.options[${optionIndex}]`;
        if (!isPlainObject(option)) return add(optionAt, `Question ${index + 1}: option ${optionIndex + 1} must be an object.`);
        if (option.label !== OPTION_LABELS[optionIndex]) add(`${optionAt}.label`, `Question ${index + 1}: option ${optionIndex + 1} must be labelled ${OPTION_LABELS[optionIndex]}.`);
        if (!isText(option.text)) add(`${optionAt}.text`, `Question ${index + 1}: option ${OPTION_LABELS[optionIndex]} needs text.`);
        if (!isCount(option.count)) add(`${optionAt}.count`, `Question ${index + 1}: option ${OPTION_LABELS[optionIndex]} count must be a whole number, 0 or more.`);
        if (typeof option.correct !== 'boolean') add(`${optionAt}.correct`, `Question ${index + 1}: option ${OPTION_LABELS[optionIndex]} correct must be true or false.`);
        if (option.correct === true) correctCount += 1;
      });
      if (correctCount !== 1) add(`${at}.options`, `Question ${index + 1}: exactly one option must be correct (found ${correctCount}).`);
    });
  }

  if (!Array.isArray(input.leaderboard)) {
    add('leaderboard', '"leaderboard" must be a list.');
  } else {
    let previousRank = 0;
    input.leaderboard.forEach((raw, index) => {
      const at = `leaderboard[${index}]`;
      if (!isPlainObject(raw)) return add(at, `Leaderboard entry ${index + 1} must be an object.`);
      if (!isCount(raw.rank) || raw.rank < 1) add(`${at}.rank`, `Leaderboard entry ${index + 1}: rank must be 1 or more.`);
      else if (raw.rank < previousRank) add(`${at}.rank`, `Leaderboard entry ${index + 1}: entries must be sorted by rank.`);
      if (isCount(raw.rank)) previousRank = raw.rank;
      if (!isText(raw.name) || raw.name.length === 0) add(`${at}.name`, `Leaderboard entry ${index + 1}: name must be text.`);
      if (!isCount(raw.score)) add(`${at}.score`, `Leaderboard entry ${index + 1}: score must be a whole number, 0 or more.`);
      if (!isCount(raw.correctAnswers)) add(`${at}.correctAnswers`, `Leaderboard entry ${index + 1}: correctAnswers must be a whole number, 0 or more.`);
      if (!isCount(raw.bestStreak)) add(`${at}.bestStreak`, `Leaderboard entry ${index + 1}: bestStreak must be a whole number, 0 or more.`);
    });
  }

  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, result: input as unknown as SessionResult };
}
