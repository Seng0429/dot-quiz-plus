import { allAnswered, tallyAnswers } from './tally';

describe('tallyAnswers', () => {
  it('counts each option and the players who did not answer', () => {
    expect(tallyAnswers([1, 1, 0, 3], 4, 6)).toEqual({ counts: [1, 2, 0, 1], noAnswer: 2 });
  });

  it('returns zeros when nobody answered', () => {
    expect(tallyAnswers([], 3, 5)).toEqual({ counts: [0, 0, 0], noAnswer: 5 });
  });

  it('works for a question with only two options', () => {
    expect(tallyAnswers([0, 1, 1], 2, 3)).toEqual({ counts: [1, 2], noAnswer: 0 });
  });

  it('throws on a choice that is not an option (that is a bug upstream)', () => {
    expect(() => tallyAnswers([4], 4, 1)).toThrow(RangeError);
    expect(() => tallyAnswers([-1], 4, 1)).toThrow(RangeError);
    expect(() => tallyAnswers([1.5], 4, 1)).toThrow(RangeError);
  });

  it('throws when there are more answers than players', () => {
    expect(() => tallyAnswers([0, 0], 4, 1)).toThrow(/2 answers but only 1 players/);
  });
});

describe('allAnswered', () => {
  it('is true when every connected player has answered', () => {
    expect(allAnswered(['a', 'b'], new Set(['a', 'b']))).toBe(true);
  });

  it('is false while someone connected has not answered', () => {
    expect(allAnswered(['a', 'b'], new Set(['a']))).toBe(false);
  });

  it('does not wait for players who are offline (they are simply not in the connected list)', () => {
    expect(allAnswered(['a'], new Set(['a', 'offline-player']))).toBe(true);
  });

  it('is false when nobody is connected, so the timer ends the question instead', () => {
    expect(allAnswered([], new Set())).toBe(false);
  });
});
