export interface RankablePlayer {
  id: string;
  name: string;
  score: number;
}

export type Ranked<T extends RankablePlayer> = T & { rank: number };

/**
 * Order players by score (highest first) and give each a rank.
 *
 * Players with the same score share a rank and the next rank is skipped (1, 2, 2, 4), as in a race.
 * Players who tie are listed in a steady order (name, then id), so the screen does not shuffle between updates.
 */
export function rankPlayers<T extends RankablePlayer>(players: readonly T[]): Ranked<T>[] {
  const sorted = [...players].sort(
    (a, b) =>
      b.score - a.score ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  const ranked: Ranked<T>[] = [];
  sorted.forEach((player, index) => {
    const previous = ranked[index - 1];
    const rank = previous && previous.score === player.score ? previous.rank : index + 1;
    ranked.push({ ...player, rank });
  });
  return ranked;
}

/**
 * How far a player moved since the last scoreboard: positive = moved up, negative = moved down, 0 = same.
 * `null` when there is no earlier rank to compare with (for example before the first question).
 */
export function rankChange(previousRank: number | undefined, rank: number): number | null {
  return previousRank === undefined ? null : previousRank - rank;
}

/** The first `count` entries. Keeps ties at the cut-off: everyone sharing the last included rank is kept. */
export function topRanked<T extends { rank: number }>(entries: readonly T[], count: number): T[] {
  if (count <= 0) return [];
  if (entries.length <= count) return [...entries];
  const cutoff = entries[count - 1];
  if (!cutoff) return [];
  return entries.filter((entry) => entry.rank <= cutoff.rank);
}
