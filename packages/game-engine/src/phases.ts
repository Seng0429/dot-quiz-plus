import { textLength } from './textLength';

/**
 * The life of a game. Every transition is decided here, so the server and the tests agree on one state machine:
 *
 *   lobby -> intro -> question -> reveal -> scoreboard -> intro -> ...
 *                                    \-> ended (after the last question's reveal)
 */
export type Phase = 'lobby' | 'intro' | 'question' | 'reveal' | 'scoreboard' | 'ended';

export type AdvanceFailure = 'no-players' | 'ended';

export type AdvanceResult = { ok: true; phase: Phase } | { ok: false; reason: AdvanceFailure };

export interface AdvanceContext {
  /** True while the current question is the final one. Only matters in the `reveal` phase. */
  isLastQuestion: boolean;
  playerCount: number;
}

/** The phase that follows `phase`, or the reason it cannot move on. */
export function advancePhase(phase: Phase, { isLastQuestion, playerCount }: AdvanceContext): AdvanceResult {
  switch (phase) {
    case 'lobby':
      return playerCount < 1 ? { ok: false, reason: 'no-players' } : { ok: true, phase: 'intro' };
    case 'intro':
      return { ok: true, phase: 'question' };
    case 'question':
      return { ok: true, phase: 'reveal' };
    case 'reveal':
      return { ok: true, phase: isLastQuestion ? 'ended' : 'scoreboard' };
    case 'scoreboard':
      return { ok: true, phase: 'intro' };
    case 'ended':
      return { ok: false, reason: 'ended' };
  }
}

/** A message a person can read, for each reason a game cannot advance. */
export function describeAdvanceFailure(reason: AdvanceFailure): string {
  return reason === 'no-players' ? 'Wait for at least one player to join.' : 'The game has already finished.';
}

const INTRO_MIN_MS = 3000;
const INTRO_MAX_MS = 8000;
const INTRO_MS_PER_CHARACTER = 40;

/** How long the "get ready" screen shows: long enough to read the question, never more than 8 seconds. */
export function introDurationMs(questionText: string): number {
  return Math.min(INTRO_MAX_MS, INTRO_MIN_MS + textLength(questionText) * INTRO_MS_PER_CHARACTER);
}
