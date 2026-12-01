import type { GameRecord } from '../domain/types';
import type { GameRepository } from './GameRepository';

export const aGame = (id: string, pin: string, overrides: Partial<GameRecord> = {}): GameRecord => ({
  id,
  pin,
  quiz: { format: 'dotquiz.quiz', version: 1, title: 't', description: '', questions: [] },
  hostTokenHash: 'h',
  phase: 'lobby',
  questionIndex: -1,
  phaseStartedAt: 0,
  phaseEndsAt: null,
  locked: false,
  createdAt: 0,
  startedAt: null,
  endedAt: null,
  players: {},
  answers: {},
  previousRanks: {},
  summaries: [],
  ...overrides,
});

export interface RepositoryUnderTest {
  repo: GameRepository;
  /** Called after each test (close connections, delete test keys). */
  cleanup?: () => Promise<void>;
}

/**
 * The behaviour EVERY GameRepository must have. The in-memory and the Redis repository both run
 * exactly these tests, so swapping one for the other cannot change how the game behaves.
 */
export function runGameRepositoryContract(name: string, make: () => Promise<RepositoryUnderTest>): void {
  describe(`${name}: GameRepository contract`, () => {
    let current: RepositoryUnderTest;
    let repo: GameRepository;

    beforeEach(async () => {
      current = await make();
      repo = current.repo;
    });
    afterEach(async () => {
      await current.cleanup?.();
    });

    it('finds a game by id and by PIN', async () => {
      await repo.create(aGame('g1', '111111'));

      expect((await repo.findById('g1'))?.pin).toBe('111111');
      expect((await repo.findByPin('111111'))?.id).toBe('g1');
      expect(await repo.findById('nope')).toBeNull();
      expect(await repo.findByPin('999999')).toBeNull();
    });

    it('keeps everything it was given, including nested players and answers', async () => {
      const game = aGame('g1', '111111', {
        players: { p1: { id: 'p1', name: 'Ana', tokenHash: 'x', connected: true, stats: { score: 5, streak: 1, bestStreak: 1, correctAnswers: 1 }, lastOutcome: null } },
        answers: { p1: { choice: 2, elapsedMs: 1234 } },
      });
      await repo.create(game);

      expect(await repo.findById('g1')).toEqual(game);
    });

    it('refuses a duplicate id or PIN, and a refused create leaves nothing behind', async () => {
      await repo.create(aGame('g1', '111111'));

      await expect(repo.create(aGame('g1', '222222'))).rejects.toThrow();
      await expect(repo.create(aGame('g2', '111111'))).rejects.toThrow();
      expect(await repo.findByPin('222222')).toBeNull();
      expect(await repo.findById('g2')).toBeNull();
    });

    it('hands out copies, so changing one does not change the stored game', async () => {
      await repo.create(aGame('g1', '111111'));

      const copy = (await repo.findById('g1'))!;
      copy.locked = true;

      expect((await repo.findById('g1'))!.locked).toBe(false);
    });

    it('update saves the change and returns its result', async () => {
      await repo.create(aGame('g1', '111111'));

      const result = await repo.update('g1', (g) => {
        g.locked = true;
        return 'done';
      });

      expect(result).toBe('done');
      expect((await repo.findById('g1'))!.locked).toBe(true);
    });

    it('update saves nothing when the change throws', async () => {
      await repo.create(aGame('g1', '111111'));

      await expect(
        repo.update('g1', (g) => {
          g.locked = true;
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');

      expect((await repo.findById('g1'))!.locked).toBe(false);
    });

    it('update returns undefined for a game that does not exist', async () => {
      expect(await repo.update('nope', () => 1)).toBeUndefined();
    });

    it('applies many updates at the same moment without losing any (the "everyone answers at once" case)', async () => {
      await repo.create(aGame('g1', '111111'));

      await Promise.all(
        Array.from({ length: 40 }, (_, i) =>
          repo.update('g1', (g) => {
            g.answers[`p${i}`] = { choice: 0, elapsedMs: i };
          }),
        ),
      );

      expect(Object.keys((await repo.findById('g1'))!.answers)).toHaveLength(40);
    });

    it('delete removes the game and frees the PIN', async () => {
      await repo.create(aGame('g1', '111111'));

      await repo.delete('g1');
      await repo.delete('g1'); // deleting twice is fine

      expect(await repo.findById('g1')).toBeNull();
      expect(await repo.findByPin('111111')).toBeNull();
      await expect(repo.create(aGame('g2', '111111'))).resolves.toBeUndefined();
    });

    it('lists the ids of the games that exist', async () => {
      await repo.create(aGame('g1', '111111'));
      await repo.create(aGame('g2', '222222'));
      await repo.delete('g1');

      expect(await repo.listIds()).toEqual(['g2']);
    });
  });
}
