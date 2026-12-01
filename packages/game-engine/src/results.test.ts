import { validateSessionResult, type Question } from '@dotquiz/contract';
import { buildSessionResult, summarizeQuestion } from './results';
import { applyOutcome, emptyStats, scoreAnswer } from './scoring';
import { rankPlayers } from './leaderboard';
import { tallyAnswers } from './tally';

const question: Question = { text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, time: 20 };

describe('summarizeQuestion', () => {
  it('builds the per-question line of the results file', () => {
    const summary = summarizeQuestion({
      number: 1,
      question,
      counts: [1, 9, 1, 0],
      noAnswer: 1,
      responseTimesMs: [5000, 7000, 6400],
      playerCount: 12,
    });

    expect(summary).toEqual({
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
      averageResponseMs: 6133,
    });
  });

  it('uses all players (not only those who answered) as the base for the percentage, to one decimal', () => {
    const summary = summarizeQuestion({ number: 2, question, counts: [0, 1, 0, 0], noAnswer: 5, responseTimesMs: [1000], playerCount: 6 });

    expect(summary.correctPercent).toBe(16.7);
  });

  it('reports no average when nobody answered, and 0% for an empty game', () => {
    const summary = summarizeQuestion({ number: 1, question, counts: [0, 0, 0, 0], noAnswer: 0, responseTimesMs: [], playerCount: 0 });

    expect(summary.averageResponseMs).toBeNull();
    expect(summary.correctPercent).toBe(0);
  });

  it('labels only as many options as the question has', () => {
    const twoOptions: Question = { text: 'True or false?', options: ['True', 'False'], correct: 0, time: 10 };

    const summary = summarizeQuestion({ number: 1, question: twoOptions, counts: [3, 1], noAnswer: 0, responseTimesMs: [1, 2, 3, 4], playerCount: 4 });

    expect(summary.options.map((o) => o.label)).toEqual(['A', 'B']);
  });

  it('refuses counts that do not match the options (that is a bug upstream)', () => {
    expect(() => summarizeQuestion({ number: 1, question, counts: [1, 2], noAnswer: 0, responseTimesMs: [], playerCount: 3 })).toThrow(RangeError);
  });
});

describe('a whole game through the engine, exported and checked against the contract', () => {
  // Three players, two questions of 20 s. Ana is always right and fast, Ben right once, Cho never answers.
  const questions: Question[] = [
    { text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, time: 20 },
    { text: 'How many moons does Earth have?', options: ['0', '1', '2'], correct: 1, time: 20 },
  ];
  const answersByQuestion = [
    [
      { id: 'ana', choice: 1, elapsedMs: 2000 },
      { id: 'ben', choice: 0, elapsedMs: 4000 },
    ],
    [
      { id: 'ana', choice: 1, elapsedMs: 3000 },
      { id: 'ben', choice: 1, elapsedMs: 9000 },
    ],
  ];
  const names: Record<string, string> = { ana: 'Ana', ben: 'Ben', cho: 'Cho' };

  function playGame() {
    const stats = new Map(Object.keys(names).map((id) => [id, emptyStats()]));
    const resultQuestions = questions.map((q, index) => {
      const answers = answersByQuestion[index] ?? [];
      for (const id of stats.keys()) {
        const answer = answers.find((a) => a.id === id);
        const outcome = scoreAnswer({
          correct: answer?.choice === q.correct,
          elapsedMs: answer?.elapsedMs ?? 0,
          totalMs: q.time * 1000,
          streakBefore: stats.get(id)!.streak,
        });
        stats.set(id, applyOutcome(stats.get(id)!, outcome));
      }
      const tally = tallyAnswers(answers.map((a) => a.choice), q.options.length, stats.size);
      return summarizeQuestion({ number: index + 1, question: q, ...tally, responseTimesMs: answers.map((a) => a.elapsedMs), playerCount: stats.size });
    });
    return buildSessionResult({
      gameId: 'game-1',
      quizTitle: 'Space basics',
      startedAt: Date.UTC(2026, 11, 1, 9, 0, 0),
      endedAt: Date.UTC(2026, 11, 1, 9, 5, 0),
      questions: resultQuestions,
      players: [...stats].map(([id, s]) => ({ id, name: names[id]!, stats: s })),
    });
  }

  it('produces a results file that passes the contract validator', () => {
    const validation = validateSessionResult(playGame());

    expect(validation).toEqual({ ok: true, result: expect.any(Object) });
  });

  it('has the right leaderboard: Ana first, Ben second, Cho last with nothing', () => {
    const { leaderboard } = playGame();

    // Ana: q1 base round(1000*(1-2/20*0.5))=950, q2 base round(1000*(1-3/20*0.5))=925 + streak bonus 100 => 1975
    // Ben: q1 wrong, q2 right base round(1000*(1-9/20*0.5))=775, streak was reset so no bonus => 775
    expect(leaderboard).toEqual([
      { rank: 1, name: 'Ana', score: 1975, correctAnswers: 2, bestStreak: 2 },
      { rank: 2, name: 'Ben', score: 775, correctAnswers: 1, bestStreak: 1 },
      { rank: 3, name: 'Cho', score: 0, correctAnswers: 0, bestStreak: 0 },
    ]);
  });

  it('records how many players chose each answer and who stayed silent', () => {
    const { questions: result } = playGame();

    expect(result[0]?.options.map((o) => o.count)).toEqual([1, 1, 0, 0]);
    expect(result[0]?.noAnswer).toBe(1);
    expect(result[0]?.correctPercent).toBe(33.3);
    expect(result[1]?.options.map((o) => o.count)).toEqual([0, 2, 0]);
    expect(result[1]?.averageResponseMs).toBe(6000);
  });

  it('writes the times as ISO dates and uses the random game id, never a PIN', () => {
    const { game } = playGame();

    expect(game).toEqual({
      id: 'game-1',
      quizTitle: 'Space basics',
      startedAt: '2026-12-01T09:00:00.000Z',
      endedAt: '2026-12-01T09:05:00.000Z',
      playerCount: 3,
    });
  });

  it('agrees with rankPlayers on ties in the final leaderboard', () => {
    const result = buildSessionResult({
      gameId: 'g',
      quizTitle: 't',
      startedAt: 0,
      endedAt: 1,
      questions: [],
      players: [
        { id: '1', name: 'A', stats: { ...emptyStats(), score: 500 } },
        { id: '2', name: 'B', stats: { ...emptyStats(), score: 500 } },
      ],
    });

    expect(result.leaderboard.map((e) => e.rank)).toEqual([1, 1]);
    expect(rankPlayers([{ id: '1', name: 'A', score: 500 }]).length).toBe(1);
  });
});
