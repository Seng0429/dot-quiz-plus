import { advancePhase, describeAdvanceFailure, introDurationMs, type Phase } from './phases';

const ctx = (overrides: Partial<{ isLastQuestion: boolean; playerCount: number }> = {}) => ({
  isLastQuestion: false,
  playerCount: 3,
  ...overrides,
});

describe('advancePhase', () => {
  it.each<[Phase, Phase]>([
    ['lobby', 'intro'],
    ['intro', 'question'],
    ['question', 'reveal'],
    ['reveal', 'scoreboard'],
    ['scoreboard', 'intro'],
  ])('moves %s to %s', (from, to) => {
    expect(advancePhase(from, ctx())).toEqual({ ok: true, phase: to });
  });

  it('refuses to start from the lobby without players', () => {
    expect(advancePhase('lobby', ctx({ playerCount: 0 }))).toEqual({ ok: false, reason: 'no-players' });
  });

  it('ends the game after the reveal of the last question, skipping the scoreboard', () => {
    expect(advancePhase('reveal', ctx({ isLastQuestion: true }))).toEqual({ ok: true, phase: 'ended' });
  });

  it('does not move on once the game has ended', () => {
    expect(advancePhase('ended', ctx())).toEqual({ ok: false, reason: 'ended' });
  });

  it('ignores the player count after the lobby (players may all drop and the game continues)', () => {
    expect(advancePhase('question', ctx({ playerCount: 0 }))).toEqual({ ok: true, phase: 'reveal' });
  });

  it('plays a whole 2-question game from lobby to ended', () => {
    const seen: Phase[] = ['lobby'];
    let phase: Phase = 'lobby';
    let question = -1;
    const total = 2;
    for (let guard = 0; guard < 20 && phase !== 'ended'; guard += 1) {
      if (phase === 'intro') question += 0; // question index is set when intro starts
      const next = advancePhase(phase, { isLastQuestion: question === total - 1, playerCount: 1 });
      if (!next.ok) throw new Error('unexpected failure');
      if (next.phase === 'intro') question += 1;
      phase = next.phase;
      seen.push(phase);
    }

    expect(seen).toEqual(['lobby', 'intro', 'question', 'reveal', 'scoreboard', 'intro', 'question', 'reveal', 'ended']);
  });
});

describe('describeAdvanceFailure', () => {
  it('gives a message a host can read', () => {
    expect(describeAdvanceFailure('no-players')).toBe('Wait for at least one player to join.');
    expect(describeAdvanceFailure('ended')).toMatch(/finished/);
  });
});

describe('introDurationMs', () => {
  it('gives short questions the 3 second minimum plus reading time', () => {
    expect(introDurationMs('')).toBe(3000);
    expect(introDurationMs('abcde')).toBe(3000 + 5 * 40);
  });

  it('never exceeds 8 seconds', () => {
    expect(introDurationMs('x'.repeat(500))).toBe(8000);
  });

  it('counts an emoji as one character', () => {
    expect(introDurationMs('🚀🚀')).toBe(3000 + 2 * 40);
  });
});
