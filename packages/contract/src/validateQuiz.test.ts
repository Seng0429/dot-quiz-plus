import { LIMITS } from './limits';
import { validQuizInput } from './testing/fixtures';
import { parseQuizJson, validateQuiz } from './validateQuiz';

type Raw = Record<string, unknown>;
const question = (raw: Raw, index: number) => (raw.questions as Raw[])[index] as Raw;

function messagesOf(input: unknown): string[] {
  const result = validateQuiz(input);
  if (result.ok) throw new Error('expected the quiz to be rejected');
  return result.problems.map((problem) => problem.message);
}

describe('validateQuiz: accepted files', () => {
  it('accepts a valid quiz and returns a clean copy', () => {
    const result = validateQuiz(validQuizInput());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.quiz.title).toBe('Space basics');
    expect(result.quiz.questions).toHaveLength(2);
    expect(result.warnings).toEqual([]);
  });

  it('fills in the default time and an empty description when they are left out', () => {
    const input = validQuizInput();
    delete input.description;

    const result = validateQuiz(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.quiz.description).toBe('');
    expect(result.quiz.questions[1]?.time).toBe(LIMITS.timeDefault);
  });

  it('trims text and strips control characters', () => {
    const input = validQuizInput();
    input.title = '  Space \u0007basics  ';
    question(input, 0).options = ['  Venus ', 'Mars\u0000', 'Jupiter', 'Mercury'];

    const result = validateQuiz(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.quiz.title).toBe('Space basics');
    expect(result.quiz.questions[0]?.options).toEqual(['Venus', 'Mars', 'Jupiter', 'Mercury']);
  });

  it('drops unknown fields so nothing unexpected reaches the game', () => {
    const input = validQuizInput();
    input.secretAdminFlag = true;
    question(input, 0).explanation = 'extra';

    const result = validateQuiz(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.quiz).not.toHaveProperty('secretAdminFlag');
    expect(result.quiz.questions[0]).not.toHaveProperty('explanation');
  });

  it('does not let a "__proto__" key pollute anything', () => {
    const text = JSON.stringify(validQuizInput()).replace('"title"', '"__proto__":{"polluted":true},"title"');

    const result = parseQuizJson(text);

    expect(result.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('counts an emoji as one character when checking limits', () => {
    const input = validQuizInput();
    input.title = '🚀'.repeat(LIMITS.titleMax);

    expect(validateQuiz(input).ok).toBe(true);
  });

  it('warns, but still accepts, when two questions have the same text', () => {
    const input = validQuizInput();
    question(input, 1).text = 'which planet is the red planet?';

    const result = validateQuiz(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.message).toMatch(/question 2 has the same text as question 1/i);
  });
});

describe('validateQuiz: the file is not a dotQuiz quiz', () => {
  it.each([
    ['null', null],
    ['a list', []],
    ['text', 'hello'],
    ['a number', 42],
  ])('rejects %s at the top level', (_name, value) => {
    expect(messagesOf(value)[0]).toMatch(/one JSON object/);
  });

  it('asks for the format field when it is missing (for example an old or foreign file)', () => {
    const input = validQuizInput();
    delete input.format;

    expect(messagesOf(input)).toEqual([expect.stringMatching(/no "format" field/)]);
  });

  it('rejects a different format, such as a results file', () => {
    const input = validQuizInput();
    input.format = 'dotquiz.session-result';

    expect(messagesOf(input)[0]).toMatch(/Unexpected format "dotquiz.session-result"/);
  });

  it('rejects a missing or unsupported version with a helpful message', () => {
    const missing = validQuizInput();
    delete missing.version;
    const future = validQuizInput();
    future.version = 2;

    expect(messagesOf(missing)[0]).toMatch(/no "version" field/);
    expect(messagesOf(future)[0]).toMatch(/Unsupported version 2. This app reads version 1/);
  });

  it('stops at the envelope instead of burying the host in field errors', () => {
    expect(validateQuiz({ title: 5, questions: 'x' })).toEqual({ ok: false, problems: [expect.objectContaining({ path: 'format' })] });
  });
});

describe('validateQuiz: quiz-level problems', () => {
  it('requires a title within the length limit', () => {
    const missing = validQuizInput();
    delete missing.title;
    const empty = validQuizInput();
    empty.title = '   ';
    const long = validQuizInput();
    long.title = 'x'.repeat(LIMITS.titleMax + 1);

    expect(messagesOf(missing)[0]).toMatch(/title must be text/);
    expect(messagesOf(empty)[0]).toMatch(/title is empty/);
    expect(messagesOf(long)[0]).toMatch(/too long \(81 characters, the limit is 80\)/);
  });

  it('rejects a description that is not text or too long', () => {
    const wrongType = validQuizInput();
    wrongType.description = 5;
    const long = validQuizInput();
    long.description = 'x'.repeat(LIMITS.descriptionMax + 1);

    expect(messagesOf(wrongType)[0]).toMatch(/description must be text/);
    expect(messagesOf(long)[0]).toMatch(/description is too long/);
  });

  it('requires 1 to 50 questions', () => {
    const none = validQuizInput();
    none.questions = [];
    const notAList = validQuizInput();
    notAList.questions = 'many';
    const tooMany = validQuizInput();
    tooMany.questions = Array.from({ length: LIMITS.questionsMax + 1 }, () => validQuizInput().questions);

    expect(messagesOf(none)[0]).toMatch(/no questions/);
    expect(messagesOf(notAList)[0]).toMatch(/"questions" must be a list/);
    expect(messagesOf(tooMany)[0]).toMatch(/51 questions. The limit is 50/);
  });
});

describe('validateQuiz: question-level problems', () => {
  it('names the question and the answer in every message', () => {
    const input = validQuizInput();
    question(input, 1).options = ['0', '', '2'];

    expect(messagesOf(input)).toEqual(['Question 2: answer B is empty.']);
  });

  it('requires 2 to 4 answers', () => {
    const one = validQuizInput();
    question(one, 0).options = ['Only'];
    question(one, 0).correct = 0;
    const five = validQuizInput();
    question(five, 0).options = ['a', 'b', 'c', 'd', 'e'];

    expect(messagesOf(one)).toEqual(['Question 1: needs 2 to 4 answers (found 1).']);
    expect(messagesOf(five)).toEqual(['Question 1: needs 2 to 4 answers (found 5).']);
  });

  it('requires "correct" to be a whole number that points at a real answer', () => {
    const outOfRange = validQuizInput();
    question(outOfRange, 0).correct = 4;
    const negative = validQuizInput();
    question(negative, 0).correct = -1;
    const fraction = validQuizInput();
    question(fraction, 0).correct = 1.5;
    const missing = validQuizInput();
    delete question(missing, 0).correct;
    const asText = validQuizInput();
    question(asText, 0).correct = '1';

    expect(messagesOf(outOfRange)[0]).toMatch(/"correct" is 4, but with 4 answers it must be between 0 and 3/);
    expect(messagesOf(negative)[0]).toMatch(/"correct" is -1/);
    expect(messagesOf(fraction)[0]).toMatch(/whole number starting at 0/);
    expect(messagesOf(missing)[0]).toMatch(/whole number starting at 0/);
    expect(messagesOf(asText)[0]).toMatch(/whole number starting at 0/);
  });

  it('rejects duplicate answers within a question, ignoring case', () => {
    const input = validQuizInput();
    question(input, 0).options = ['Mars', 'mars', 'Jupiter'];

    expect(messagesOf(input)).toEqual(['Question 1: two answers are the same ("mars").']);
  });

  it('checks the time range and type, but allows leaving it out', () => {
    const tooShort = validQuizInput();
    question(tooShort, 0).time = 4;
    const tooLong = validQuizInput();
    question(tooLong, 0).time = 121;
    const fraction = validQuizInput();
    question(fraction, 0).time = 10.5;

    expect(messagesOf(tooShort)[0]).toMatch(/"time" is 4 seconds, it must be between 5 and 120/);
    expect(messagesOf(tooLong)[0]).toMatch(/"time" is 121 seconds/);
    expect(messagesOf(fraction)[0]).toMatch(/whole number of seconds/);
  });

  it('rejects a question that is not an object', () => {
    const input = validQuizInput();
    input.questions = [validQuizInput().questions, 'oops'];

    expect(messagesOf(input)).toEqual(expect.arrayContaining(['Question 2 must be an object (found a string).']));
  });

  it('limits question and answer length', () => {
    const input = validQuizInput();
    question(input, 0).text = 'q'.repeat(LIMITS.questionTextMax + 1);
    question(input, 1).options = ['ok', 'x'.repeat(LIMITS.optionTextMax + 1), 'fine'];

    const messages = messagesOf(input);

    expect(messages[0]).toMatch(/Question 1: the question text is too long/);
    expect(messages[1]).toMatch(/Question 2: answer B is too long/);
  });
});

describe('validateQuiz: reporting', () => {
  it('reports every problem in one go, so the host can fix the file at once', () => {
    const input = validQuizInput();
    input.title = '';
    question(input, 0).correct = 9;
    question(input, 1).options = ['only one'];
    question(input, 1).time = 1;

    const messages = messagesOf(input);

    expect(messages.length).toBeGreaterThanOrEqual(4);
    expect(messages.join('\n')).toMatch(/title is empty/);
    expect(messages.join('\n')).toMatch(/Question 1: "correct" is 9/);
    expect(messages.join('\n')).toMatch(/Question 2: needs 2 to 4 answers/);
    expect(messages.join('\n')).toMatch(/Question 2: "time" is 1 seconds/);
  });

  it('gives each problem a machine-readable path as well as a message', () => {
    const input = validQuizInput();
    question(input, 1).correct = 7;

    const result = validateQuiz(input);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]?.path).toBe('questions[1].correct');
  });

  it('caps the report at 50 problems plus one summary line', () => {
    const input = validQuizInput();
    input.questions = Array.from({ length: 50 }, () => ({ text: '', options: ['a'], correct: 5 }));

    const result = validateQuiz(input);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toHaveLength(51);
    expect(result.problems[50]?.message).toMatch(/^\.\.\.and \d+ more problems\.$/);
  });
});

describe('parseQuizJson', () => {
  it('parses and validates text', () => {
    expect(parseQuizJson(JSON.stringify(validQuizInput())).ok).toBe(true);
  });

  it('accepts a file that starts with a byte-order mark (common from Windows editors)', () => {
    expect(parseQuizJson('﻿' + JSON.stringify(validQuizInput())).ok).toBe(true);
  });

  it('explains when the text is not JSON', () => {
    const result = parseQuizJson('{ "title": oops');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]?.message).toMatch(/not valid JSON/);
  });

  it('refuses oversized input before parsing it', () => {
    const huge = JSON.stringify({ ...validQuizInput(), padding: 'x'.repeat(LIMITS.fileMaxBytes) });

    const result = parseQuizJson(huge);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]?.message).toMatch(/too large \(\d+ KB, the limit is 256 KB\)/);
  });

  it('counts bytes, not characters, when applying the size limit', () => {
    // 3 bytes per character, so this is under the limit in characters but over it in bytes.
    const text = JSON.stringify({ x: '你'.repeat(Math.floor(LIMITS.fileMaxBytes / 3) + 10) });

    expect(parseQuizJson(text).ok).toBe(false);
    expect((parseQuizJson(text) as { problems: { message: string }[] }).problems[0]?.message).toMatch(/too large/);
  });

  it('does not throw on non-string input', () => {
    expect(parseQuizJson(undefined as unknown as string).ok).toBe(false);
  });
});
