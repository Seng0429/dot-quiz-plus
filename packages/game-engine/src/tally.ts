export interface Tally {
  /** counts[i] = how many players chose option i. */
  counts: number[];
  /** Players who did not answer. */
  noAnswer: number;
}

/**
 * Count how many players chose each option.
 *
 * The server checks every answer when it arrives, so an out-of-range choice here means a bug, not bad input.
 * It throws instead of quietly counting wrong numbers.
 */
export function tallyAnswers(choices: readonly number[], optionCount: number, playerCount: number): Tally {
  if (choices.length > playerCount) {
    throw new RangeError(`tallyAnswers: ${choices.length} answers but only ${playerCount} players`);
  }
  const counts = Array.from({ length: optionCount }, () => 0);
  for (const choice of choices) {
    if (!Number.isInteger(choice) || choice < 0 || choice >= optionCount) {
      throw new RangeError(`tallyAnswers: choice ${choice} is not one of the ${optionCount} options`);
    }
    counts[choice] = (counts[choice] ?? 0) + 1;
  }
  return { counts, noAnswer: playerCount - choices.length };
}

/**
 * True when every connected player has answered, so the question can end early.
 * Players who are offline are not waited for. If nobody is connected it is false: the timer ends the question.
 */
export function allAnswered(connectedPlayerIds: Iterable<string>, answeredPlayerIds: ReadonlySet<string>): boolean {
  let connected = 0;
  for (const id of connectedPlayerIds) {
    connected += 1;
    if (!answeredPlayerIds.has(id)) return false;
  }
  return connected > 0;
}
