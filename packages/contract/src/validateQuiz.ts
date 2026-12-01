import { QUIZ_FORMAT_ID, QUIZ_FORMAT_VERSION } from './formats';
import { LIMITS, OPTION_LABELS } from './limits';
import { cleanText, isPlainObject, textLength } from './text';
import type { Problem, Question, QuizValidation } from './types';

/** Never return a wall of errors. After this many, one summary line says how many were left out. */
const MAX_PROBLEMS = 50;

class Problems {
  private readonly list: Problem[] = [];
  private overflow = 0;

  add(path: string, message: string): void {
    if (this.list.length < MAX_PROBLEMS) this.list.push({ path, message });
    else this.overflow += 1;
  }

  get count(): number {
    return this.list.length + this.overflow;
  }

  toArray(): Problem[] {
    if (this.overflow === 0) return [...this.list];
    return [...this.list, { path: '', message: `...and ${this.overflow} more problem${this.overflow === 1 ? '' : 's'}.` }];
  }
}

function describeType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'a list';
  return typeof value === 'object' ? 'an object' : `a ${typeof value}`;
}

/** Read a required text field. Returns the cleaned text, or `null` if it was reported as a problem. */
function readText(
  value: unknown,
  { path, label, min, max, problems }: { path: string; label: string; min: number; max: number; problems: Problems },
): string | null {
  if (typeof value !== 'string') {
    problems.add(path, `${label} must be text (found ${describeType(value)}).`);
    return null;
  }
  const text = cleanText(value);
  const length = textLength(text);
  if (length < min) {
    problems.add(path, `${label} is empty.`);
    return null;
  }
  if (length > max) {
    problems.add(path, `${label} is too long (${length} characters, the limit is ${max}).`);
    return null;
  }
  return text;
}

function validateQuestion(raw: unknown, index: number, problems: Problems): Question | null {
  const at = `questions[${index}]`;
  const who = `Question ${index + 1}`;

  if (!isPlainObject(raw)) {
    problems.add(at, `${who} must be an object (found ${describeType(raw)}).`);
    return null;
  }

  const before = problems.count;
  const text = readText(raw.text, { path: `${at}.text`, label: `${who}: the question text`, min: 1, max: LIMITS.questionTextMax, problems });

  // options
  const options: string[] = [];
  if (!Array.isArray(raw.options)) {
    problems.add(`${at}.options`, `${who}: "options" must be a list of answers (found ${describeType(raw.options)}).`);
  } else {
    if (raw.options.length < LIMITS.optionsMin || raw.options.length > LIMITS.optionsMax) {
      problems.add(
        `${at}.options`,
        `${who}: needs ${LIMITS.optionsMin} to ${LIMITS.optionsMax} answers (found ${raw.options.length}).`,
      );
    }
    raw.options.slice(0, LIMITS.optionsMax).forEach((option, optionIndex) => {
      const label = OPTION_LABELS[optionIndex];
      const value = readText(option, {
        path: `${at}.options[${optionIndex}]`,
        label: `${who}: answer ${label}`,
        min: 1,
        max: LIMITS.optionTextMax,
        problems,
      });
      if (value !== null) options.push(value);
    });
    const seen = new Set<string>();
    for (const option of options) {
      const key = option.toLocaleLowerCase();
      if (seen.has(key)) {
        problems.add(`${at}.options`, `${who}: two answers are the same ("${option}").`);
        break;
      }
      seen.add(key);
    }
  }

  // correct
  const optionCount = Array.isArray(raw.options) ? Math.min(raw.options.length, LIMITS.optionsMax) : 0;
  const correct = raw.correct;
  if (typeof correct !== 'number' || !Number.isInteger(correct)) {
    problems.add(`${at}.correct`, `${who}: "correct" must be the position of the right answer, a whole number starting at 0.`);
  } else if (correct < 0 || correct >= optionCount) {
    problems.add(
      `${at}.correct`,
      optionCount === 0
        ? `${who}: "correct" points at an answer that does not exist.`
        : `${who}: "correct" is ${correct}, but with ${optionCount} answers it must be between 0 and ${optionCount - 1}.`,
    );
  }

  // time
  let time: number = LIMITS.timeDefault;
  if (raw.time !== undefined) {
    if (typeof raw.time !== 'number' || !Number.isInteger(raw.time)) {
      problems.add(`${at}.time`, `${who}: "time" must be a whole number of seconds.`);
    } else if (raw.time < LIMITS.timeMin || raw.time > LIMITS.timeMax) {
      problems.add(`${at}.time`, `${who}: "time" is ${raw.time} seconds, it must be between ${LIMITS.timeMin} and ${LIMITS.timeMax}.`);
    } else {
      time = raw.time;
    }
  }

  if (problems.count > before || text === null) return null;
  return { text, options, correct: correct as number, time };
}

/**
 * Check an already-parsed value against the quiz format (version 1).
 *
 * Reports EVERY problem it can find, so a host can fix a file in one go instead of one error at a time.
 * On success it returns a clean copy built only from known fields: extra fields in the file are dropped and
 * text is trimmed, so nothing unexpected ever reaches the game.
 */
export function validateQuiz(input: unknown): QuizValidation {
  if (!isPlainObject(input)) {
    return { ok: false, problems: [{ path: '', message: `The file must contain one JSON object (found ${describeType(input)}).` }] };
  }

  // Envelope first. If we do not recognise the file at all, per-field errors would only be noise.
  if (input.format === undefined) {
    return {
      ok: false,
      problems: [{ path: 'format', message: `This file has no "format" field. A dotQuiz quiz starts with "format": "${QUIZ_FORMAT_ID}".` }],
    };
  }
  if (input.format !== QUIZ_FORMAT_ID) {
    return {
      ok: false,
      problems: [{ path: 'format', message: `Unexpected format ${JSON.stringify(input.format)}. Expected "${QUIZ_FORMAT_ID}".` }],
    };
  }
  if (input.version !== QUIZ_FORMAT_VERSION) {
    return {
      ok: false,
      problems: [
        {
          path: 'version',
          message:
            input.version === undefined
              ? `This file has no "version" field. Add "version": ${QUIZ_FORMAT_VERSION}.`
              : `Unsupported version ${JSON.stringify(input.version)}. This app reads version ${QUIZ_FORMAT_VERSION}.`,
        },
      ],
    };
  }

  const problems = new Problems();
  const title = readText(input.title, { path: 'title', label: 'The title', min: 1, max: LIMITS.titleMax, problems });

  let description = '';
  if (input.description !== undefined) {
    if (typeof input.description !== 'string') {
      problems.add('description', `The description must be text (found ${describeType(input.description)}).`);
    } else {
      description = cleanText(input.description);
      if (textLength(description) > LIMITS.descriptionMax) {
        problems.add('description', `The description is too long (${textLength(description)} characters, the limit is ${LIMITS.descriptionMax}).`);
      }
    }
  }

  const questions: Question[] = [];
  const warnings: Problem[] = [];
  if (!Array.isArray(input.questions)) {
    problems.add('questions', `"questions" must be a list (found ${describeType(input.questions)}).`);
  } else {
    if (input.questions.length < LIMITS.questionsMin) {
      problems.add('questions', 'The quiz has no questions. Add at least one.');
    } else if (input.questions.length > LIMITS.questionsMax) {
      problems.add('questions', `The quiz has ${input.questions.length} questions. The limit is ${LIMITS.questionsMax}.`);
    }
    input.questions.slice(0, LIMITS.questionsMax).forEach((raw, index) => {
      const question = validateQuestion(raw, index, problems);
      if (question) questions.push(question);
    });

    const firstSeen = new Map<string, number>();
    questions.forEach((question, position) => {
      const key = question.text.toLocaleLowerCase();
      const earlier = firstSeen.get(key);
      if (earlier === undefined) firstSeen.set(key, position);
      else warnings.push({ path: `questions[${position}].text`, message: `Question ${position + 1} has the same text as question ${earlier + 1}.` });
    });
  }

  if (problems.count > 0 || title === null) return { ok: false, problems: problems.toArray() };

  return {
    ok: true,
    quiz: { format: QUIZ_FORMAT_ID, version: QUIZ_FORMAT_VERSION, title, description, questions },
    warnings,
  };
}

/**
 * Parse and validate quiz file text. Use this for anything that arrives as a string (a file upload, a socket payload).
 * Refuses oversized input before parsing.
 */
export function parseQuizJson(text: string, maxBytes: number = LIMITS.fileMaxBytes): QuizValidation {
  if (typeof text !== 'string') {
    return { ok: false, problems: [{ path: '', message: 'The file could not be read as text.' }] };
  }
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > maxBytes) {
    return { ok: false, problems: [{ path: '', message: `The file is too large (${Math.ceil(bytes / 1024)} KB, the limit is ${Math.floor(maxBytes / 1024)} KB).` }] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch (error) {
    const detail = error instanceof Error ? ` (${error.message.slice(0, 120)})` : '';
    return { ok: false, problems: [{ path: '', message: `The file is not valid JSON${detail}.` }] };
  }
  return validateQuiz(parsed);
}
