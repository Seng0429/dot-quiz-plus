/**
 * @jest-environment node
 *
 * Needs a running Redis: `docker compose up -d redis` (or any redis-server).
 * TEST_REDIS_URL picks another address. SKIP_REDIS_TESTS=1 skips this file on purpose.
 * Without Redis and without that switch the tests FAIL, because a silently skipped test proves nothing.
 */
import { Redis } from 'ioredis';
import { aGame, runGameRepositoryContract } from '../gameRepositoryContract';
import { RedisGameRepository } from './RedisGameRepository';

const url = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379';

async function reachable(): Promise<boolean> {
  const probe = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null });
  probe.on('error', () => undefined);
  try {
    await probe.connect();
    await probe.ping();
    return true;
  } catch {
    return false;
  } finally {
    probe.disconnect();
  }
}

const suite = process.env.SKIP_REDIS_TESTS ? describe.skip : describe;

beforeAll(async () => {
  if (process.env.SKIP_REDIS_TESTS) return;
  if (!(await reachable())) {
    throw new Error(`No Redis at ${url}. Start one with "docker compose up -d redis", or set SKIP_REDIS_TESTS=1 to skip these tests.`);
  }
});

/** A fresh prefix per test, so tests never see each other's keys. */
let counter = 0;
const freshPrefix = () => `test:${process.pid}:${Date.now()}:${(counter += 1)}:`;

/** Give up at once when Redis is down (the default is to retry for ever, which would hang the test run). */
const connect = () => new Redis(url, { retryStrategy: () => null, maxRetriesPerRequest: 1 });

async function makeRepo(options: { activeTtlSeconds?: number; endedTtlSeconds?: number } = {}) {
  const redis = connect();
  const prefix = freshPrefix();
  const repo = new RedisGameRepository({ redis, prefix, ...options });
  const cleanup = async () => {
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length > 0) await redis.del(...keys);
    redis.disconnect();
  };
  return { repo, redis, prefix, cleanup };
}

suite('RedisGameRepository', () => {
  runGameRepositoryContract('RedisGameRepository', async () => {
    const { repo, cleanup } = await makeRepo();
    return { repo, cleanup };
  });

  it('keeps one game under two keys: the game, and the PIN pointing to it', async () => {
      const { repo, redis, prefix, cleanup } = await makeRepo();
      await repo.create(aGame('g1', '111111'));

      expect(await redis.get(`${prefix}pin:111111`)).toBe('g1');
      expect(JSON.parse((await redis.get(`${prefix}game:g1`))!).pin).toBe('111111');
      await cleanup();
  });

  it('gives every key a time limit, so abandoned games disappear by themselves', async () => {
      const { repo, redis, prefix, cleanup } = await makeRepo({ activeTtlSeconds: 600, endedTtlSeconds: 60 });
      await repo.create(aGame('g1', '111111'));

      expect(await redis.ttl(`${prefix}game:g1`)).toBeGreaterThan(590);
      expect(await redis.ttl(`${prefix}pin:111111`)).toBeGreaterThan(590);
      await cleanup();
  });

  it('shortens the time limit when the game ends, and keeps the PIN key in step', async () => {
      const { repo, redis, prefix, cleanup } = await makeRepo({ activeTtlSeconds: 600, endedTtlSeconds: 60 });
      await repo.create(aGame('g1', '111111'));

      await repo.update('g1', (g) => {
        g.phase = 'ended';
      });

      expect(await redis.ttl(`${prefix}game:g1`)).toBeLessThanOrEqual(60);
      expect(await redis.ttl(`${prefix}pin:111111`)).toBeLessThanOrEqual(60);
      await cleanup();
  });

  it('really expires: after the time limit the game is gone and the PIN is free', async () => {
      const { repo, cleanup } = await makeRepo({ activeTtlSeconds: 1 });
      await repo.create(aGame('g1', '111111'));

      await new Promise((resolve) => setTimeout(resolve, 1300));

      expect(await repo.findById('g1')).toBeNull();
      expect(await repo.findByPin('111111')).toBeNull();
      await cleanup();
  });

  it('survives two servers changing the same game at once (each with its own connection)', async () => {
      const first = await makeRepo();
      const redisB = connect();
      const second = new RedisGameRepository({ redis: redisB, prefix: first.prefix });
      await first.repo.create(aGame('g1', '111111'));

      await Promise.all(
        Array.from({ length: 60 }, (_, i) =>
          (i % 2 === 0 ? first.repo : second).update('g1', (g) => {
            g.answers[`p${i}`] = { choice: 1, elapsedMs: i };
          }),
        ),
      );

      expect(Object.keys((await first.repo.findById('g1'))!.answers)).toHaveLength(60);
      redisB.disconnect();
      await first.cleanup();
  });

  it('a game written by one repository is read by a new one (what a server restart looks like)', async () => {
      const before = await makeRepo();
      await before.repo.create(aGame('g1', '111111', { phase: 'question', questionIndex: 3 }));
      const afterRedis = connect();
      const after = new RedisGameRepository({ redis: afterRedis, prefix: before.prefix });

      expect(await after.findByPin('111111')).toMatchObject({ id: 'g1', phase: 'question', questionIndex: 3 });
      afterRedis.disconnect();
      await before.cleanup();
  });
});
