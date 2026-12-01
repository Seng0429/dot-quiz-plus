import { SCORING, applyOutcome, emptyStats, scoreAnswer } from './scoring';

describe('scoreAnswer: speed points', () => {
  // totalMs = 20 000. base = round(1000 * (1 - elapsed/total * 0.5))
  it.each([
    ['instant answer', 0, 1000],
    ['quarter of the time', 5000, 875],
    ['half of the time', 10000, 750],
    ['last moment', 20000, 500],
  ])('%s earns the expected base points', (_name, elapsedMs, expectedBase) => {
    const outcome = scoreAnswer({ correct: true, elapsedMs, totalMs: 20000, streakBefore: 0 });

    expect(outcome.base).toBe(expectedBase);
    expect(outcome.bonus).toBe(0);
    expect(outcome.points).toBe(expectedBase);
  });

  it('keeps a late or negative time inside the question window', () => {
    expect(scoreAnswer({ correct: true, elapsedMs: 999999, totalMs: 20000, streakBefore: 0 }).base).toBe(500);
    expect(scoreAnswer({ correct: true, elapsedMs: -50, totalMs: 20000, streakBefore: 0 }).base).toBe(1000);
  });

  it('rounds to a whole number of points', () => {
    // 1000 * (1 - 3333/20000 * 0.5) = 916.675 -> 917
    expect(scoreAnswer({ correct: true, elapsedMs: 3333, totalMs: 20000, streakBefore: 0 }).base).toBe(917);
  });
});

describe('scoreAnswer: streaks', () => {
  it('gives no bonus for the first correct answer', () => {
    expect(scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: 0 })).toMatchObject({ bonus: 0, streak: 1 });
  });

  it('adds 100 for each further correct answer in a row', () => {
    expect(scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: 1 })).toMatchObject({ bonus: 100, streak: 2 });
    expect(scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: 2 })).toMatchObject({ bonus: 200, streak: 3 });
  });

  it('caps the bonus at +500 but keeps counting the streak', () => {
    const outcome = scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: 9 });

    expect(outcome.bonus).toBe(SCORING.streakBonus * SCORING.streakBonusCap);
    expect(outcome.streak).toBe(10);
  });

  it('matches the documented worked example: 20 s question, 5 s, third correct in a row = 1075', () => {
    expect(scoreAnswer({ correct: true, elapsedMs: 5000, totalMs: 20000, streakBefore: 2 })).toEqual({
      correct: true,
      base: 875,
      bonus: 200,
      points: 1075,
      streak: 3,
    });
  });
});

describe('scoreAnswer: wrong or missing answers', () => {
  it('earns nothing and resets the streak, whatever the speed', () => {
    expect(scoreAnswer({ correct: false, elapsedMs: 0, totalMs: 20000, streakBefore: 4 })).toEqual({
      correct: false,
      base: 0,
      bonus: 0,
      points: 0,
      streak: 0,
    });
  });
});

describe('scoreAnswer: bad input is a bug, not something to guess around', () => {
  it('rejects a question with no time', () => {
    expect(() => scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 0, streakBefore: 0 })).toThrow(RangeError);
    expect(() => scoreAnswer({ correct: true, elapsedMs: 0, totalMs: NaN, streakBefore: 0 })).toThrow(RangeError);
  });

  it('rejects an impossible streak', () => {
    expect(() => scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 1000, streakBefore: -1 })).toThrow(RangeError);
    expect(() => scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 1000, streakBefore: 1.5 })).toThrow(RangeError);
  });
});

describe('applyOutcome', () => {
  it('accumulates score, streak, best streak and correct answers', () => {
    let stats = emptyStats();
    stats = applyOutcome(stats, scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: stats.streak }));
    stats = applyOutcome(stats, scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: stats.streak }));
    stats = applyOutcome(stats, scoreAnswer({ correct: false, elapsedMs: 0, totalMs: 10000, streakBefore: stats.streak }));
    stats = applyOutcome(stats, scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: stats.streak }));

    expect(stats).toEqual({ score: 1000 + 1100 + 0 + 1000, streak: 1, bestStreak: 2, correctAnswers: 3 });
  });

  it('does not change the stats object it was given', () => {
    const before = emptyStats();

    applyOutcome(before, scoreAnswer({ correct: true, elapsedMs: 0, totalMs: 10000, streakBefore: 0 }));

    expect(before).toEqual({ score: 0, streak: 0, bestStreak: 0, correctAnswers: 0 });
  });
});
