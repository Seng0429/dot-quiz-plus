import { rankChange, rankPlayers, topRanked } from './leaderboard';

const player = (id: string, name: string, score: number) => ({ id, name, score });

describe('rankPlayers', () => {
  it('orders by score, highest first, and numbers the ranks', () => {
    const ranked = rankPlayers([player('1', 'Ben', 500), player('2', 'Ana', 900), player('3', 'Cho', 100)]);

    expect(ranked.map((p) => [p.rank, p.name])).toEqual([
      [1, 'Ana'],
      [2, 'Ben'],
      [3, 'Cho'],
    ]);
  });

  it('gives tied players the same rank and skips the next one (1, 2, 2, 4)', () => {
    const ranked = rankPlayers([player('1', 'A', 900), player('2', 'B', 700), player('3', 'C', 700), player('4', 'D', 100)]);

    expect(ranked.map((p) => p.rank)).toEqual([1, 2, 2, 4]);
  });

  it('lists tied players in a steady order: name (ignoring case), then id', () => {
    const first = rankPlayers([player('9', 'zed', 100), player('2', 'Amy', 100), player('1', 'amy', 100)]);
    const second = rankPlayers([player('1', 'amy', 100), player('9', 'zed', 100), player('2', 'Amy', 100)]);

    expect(first.map((p) => p.id)).toEqual(['1', '2', '9']);
    expect(second.map((p) => p.id)).toEqual(first.map((p) => p.id));
  });

  it('keeps extra fields on each player', () => {
    const ranked = rankPlayers([{ id: '1', name: 'Ana', score: 10, connected: false }]);

    expect(ranked[0]).toEqual({ id: '1', name: 'Ana', score: 10, connected: false, rank: 1 });
  });

  it('handles an empty game and does not change its input', () => {
    const input = [player('1', 'B', 1), player('2', 'A', 2)];
    const copy = structuredClone(input);

    expect(rankPlayers([])).toEqual([]);
    rankPlayers(input);
    expect(input).toEqual(copy);
  });

  it('ranks everyone 1 when all scores are equal', () => {
    expect(rankPlayers([player('1', 'A', 0), player('2', 'B', 0)]).map((p) => p.rank)).toEqual([1, 1]);
  });
});

describe('rankChange', () => {
  it('is positive when a player moved up, negative when down, zero when unchanged', () => {
    expect(rankChange(5, 2)).toBe(3);
    expect(rankChange(1, 4)).toBe(-3);
    expect(rankChange(3, 3)).toBe(0);
  });

  it('is null when there is nothing to compare with', () => {
    expect(rankChange(undefined, 1)).toBeNull();
  });
});

describe('topRanked', () => {
  const entries = rankPlayers([player('1', 'A', 900), player('2', 'B', 700), player('3', 'C', 700), player('4', 'D', 100)]);

  it('returns the first N entries', () => {
    expect(topRanked(entries, 1).map((e) => e.name)).toEqual(['A']);
  });

  it('keeps everyone who ties at the cut-off, so nobody is dropped unfairly', () => {
    expect(topRanked(entries, 2).map((e) => e.name)).toEqual(['A', 'B', 'C']);
  });

  it('returns everything when N is larger than the list, and nothing for N of 0 or less', () => {
    expect(topRanked(entries, 10)).toHaveLength(4);
    expect(topRanked(entries, 0)).toEqual([]);
    expect(topRanked(entries, -1)).toEqual([]);
  });
});
