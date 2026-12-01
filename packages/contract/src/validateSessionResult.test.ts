import { validateSessionResult } from './validateSessionResult';

function validResult(): Record<string, unknown> {
  return {
    format: 'dotquiz.session-result',
    version: 1,
    game: {
      id: 'b7e1c0f2-4f5e-4d0e-9a53-6d1a1b2c3d4e',
      quizTitle: 'Space basics',
      startedAt: '2026-12-01T09:00:12.000Z',
      endedAt: '2026-12-01T09:14:40.000Z',
      playerCount: 12,
    },
    questions: [
      {
        number: 1,
        text: 'Which planet is the Red Planet?',
        options: [
          { label: 'A', text: 'Venus', count: 1, correct: false },
          { label: 'B', text: 'Mars', count: 9, correct: true },
          { label: 'C', text: 'Jupiter', count: 1, correct: false },
          { label: 'D', text: 'Mercury', count: 0, correct: false },
        ],
        noAnswer: 1,
        correctPercent: 75,
        averageResponseMs: 6400,
      },
    ],
    leaderboard: [
      { rank: 1, name: 'Ana', score: 8450, correctAnswers: 7, bestStreak: 5 },
      { rank: 2, name: 'Ben', score: 7000, correctAnswers: 6, bestStreak: 3 },
      { rank: 2, name: 'Cho', score: 7000, correctAnswers: 6, bestStreak: 2 },
    ],
  };
}

function messagesOf(input: unknown): string {
  const result = validateSessionResult(input);
  if (result.ok) throw new Error('expected the result to be rejected');
  return result.problems.map((problem) => problem.message).join('\n');
}

describe('validateSessionResult', () => {
  it('accepts a well-formed result, including tied ranks', () => {
    expect(validateSessionResult(validResult()).ok).toBe(true);
  });

  it('accepts a question nobody answered (average is null)', () => {
    const input = validResult();
    const first = (input.questions as Record<string, unknown>[])[0] as Record<string, unknown>;
    first.averageResponseMs = null;
    first.noAnswer = 12;
    first.correctPercent = 0;

    expect(validateSessionResult(input).ok).toBe(true);
  });

  it('rejects a quiz file passed in by mistake', () => {
    expect(messagesOf({ format: 'dotquiz.quiz', version: 1 })).toMatch(/Expected format "dotquiz.session-result"/);
  });

  it('rejects non-objects', () => {
    expect(messagesOf(null)).toMatch(/one JSON object/);
  });

  it('checks the game block', () => {
    const input = validResult();
    input.game = { id: '', quizTitle: 5, startedAt: 'yesterday', endedAt: 'x', playerCount: -1 };

    const messages = messagesOf(input);

    expect(messages).toMatch(/game.id/);
    expect(messages).toMatch(/game.quizTitle/);
    expect(messages).toMatch(/game.startedAt/);
    expect(messages).toMatch(/game.playerCount/);
  });

  it('rejects a game that ends before it starts', () => {
    const input = validResult();
    (input.game as Record<string, unknown>).endedAt = '2026-12-01T08:00:00.000Z';

    expect(messagesOf(input)).toMatch(/endedAt is before/);
  });

  it('requires exactly one correct option per question', () => {
    const input = validResult();
    const options = ((input.questions as Record<string, unknown>[])[0] as { options: { correct: boolean }[] }).options;
    options[0]!.correct = true;

    expect(messagesOf(input)).toMatch(/exactly one option must be correct \(found 2\)/);
  });

  it('requires option labels A, B, C, D in order and non-negative counts', () => {
    const input = validResult();
    const options = ((input.questions as Record<string, unknown>[])[0] as { options: Record<string, unknown>[] }).options;
    options[1]!.label = 'C';
    options[2]!.count = -4;

    const messages = messagesOf(input);

    expect(messages).toMatch(/option 2 must be labelled B/);
    expect(messages).toMatch(/option C count/);
  });

  it('requires question numbers to run 1, 2, 3 in order', () => {
    const input = validResult();
    ((input.questions as Record<string, unknown>[])[0] as Record<string, unknown>).number = 2;

    expect(messagesOf(input)).toMatch(/must have number 1/);
  });

  it('requires correctPercent between 0 and 100', () => {
    const input = validResult();
    ((input.questions as Record<string, unknown>[])[0] as Record<string, unknown>).correctPercent = 120;

    expect(messagesOf(input)).toMatch(/correctPercent must be between 0 and 100/);
  });

  it('requires the leaderboard to be sorted by rank with valid numbers', () => {
    const input = validResult();
    (input.leaderboard as Record<string, unknown>[]).reverse();

    expect(messagesOf(input)).toMatch(/sorted by rank/);
  });

  it('rejects bad leaderboard values', () => {
    const input = validResult();
    input.leaderboard = [{ rank: 0, name: '', score: -1, correctAnswers: 1.5, bestStreak: 'x' }];

    const messages = messagesOf(input);

    expect(messages).toMatch(/rank must be 1 or more/);
    expect(messages).toMatch(/name must be text/);
    expect(messages).toMatch(/score must be a whole number/);
    expect(messages).toMatch(/correctAnswers/);
    expect(messages).toMatch(/bestStreak/);
  });
});
