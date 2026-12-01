import type { Redis } from 'ioredis';
import type { GameRecord } from '../../domain/types';
import type { GameRepository } from '../GameRepository';

export interface RedisGameRepositoryOptions {
  redis: Redis;
  /** Put in front of every key, so several apps or test runs can share one Redis. */
  prefix?: string;
  /** How long a game that is still being played is kept after its last change. */
  activeTtlSeconds?: number;
  /** How long a finished game is kept (long enough to download the results again). */
  endedTtlSeconds?: number;
}

const SIX_HOURS = 6 * 60 * 60;
const ONE_HOUR = 60 * 60;
const MAX_ATTEMPTS = 25;

/**
 * Keeps games in Redis, so they survive a restart of this server.
 *
 * Keys (see docs/REDIS_NOTES.md):
 *   {prefix}game:{id}   STRING  the whole game as JSON, with a TTL
 *   {prefix}pin:{pin}   STRING  the game id for a PIN, with the same TTL
 *
 * `update` is a transaction: WATCH the key, read it, run the change, write with MULTI/EXEC. If anything else
 * changed the key in between, EXEC does nothing and we try again. That is how two servers (or a timer and the
 * last answer) can never overwrite each other.
 */
export class RedisGameRepository implements GameRepository {
  private readonly redis: Redis;
  private readonly prefix: string;
  private readonly activeTtl: number;
  private readonly endedTtl: number;
  /**
   * WATCH belongs to the connection, not to one call. Two transactions interleaved on one connection would
   * cancel each other's watch, so this repository runs its transactions one after the other.
   */
  private queue: Promise<unknown> = Promise.resolve();

  constructor({ redis, prefix = 'dotquiz:', activeTtlSeconds = SIX_HOURS, endedTtlSeconds = ONE_HOUR }: RedisGameRepositoryOptions) {
    this.redis = redis;
    this.prefix = prefix;
    this.activeTtl = activeTtlSeconds;
    this.endedTtl = endedTtlSeconds;
  }

  private gameKey = (id: string) => `${this.prefix}game:${id}`;
  private pinKey = (pin: string) => `${this.prefix}pin:${pin}`;
  private ttlFor = (game: GameRecord) => (game.phase === 'ended' ? this.endedTtl : this.activeTtl);

  async create(game: GameRecord): Promise<void> {
    const ttl = this.ttlFor(game);
    // NX = only if the key does not exist yet. The PIN goes first: it is the one that can clash between games.
    const pinTaken = (await this.redis.set(this.pinKey(game.pin), game.id, 'EX', ttl, 'NX')) === null;
    if (pinTaken) throw new Error(`PIN ${game.pin} is already in use`);
    const created = await this.redis.set(this.gameKey(game.id), JSON.stringify(game), 'EX', ttl, 'NX');
    if (created === null) {
      await this.redis.del(this.pinKey(game.pin));
      throw new Error(`Game ${game.id} already exists`);
    }
  }

  async findById(id: string): Promise<GameRecord | null> {
    const json = await this.redis.get(this.gameKey(id));
    return json === null ? null : (JSON.parse(json) as GameRecord);
  }

  async findByPin(pin: string): Promise<GameRecord | null> {
    const id = await this.redis.get(this.pinKey(pin));
    return id === null ? null : this.findById(id);
  }

  update<T>(id: string, change: (game: GameRecord) => T): Promise<T | undefined> {
    const run = this.queue.then(() => this.transaction(id, change));
    this.queue = run.catch(() => undefined); // a failed update must not block the ones behind it
    return run;
  }

  private async transaction<T>(id: string, change: (game: GameRecord) => T): Promise<T | undefined> {
    const key = this.gameKey(id);
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      await this.redis.watch(key);
      try {
        const json = await this.redis.get(key);
        if (json === null) {
          await this.redis.unwatch();
          return undefined;
        }
        const game = JSON.parse(json) as GameRecord;
        const result = change(game);
        const ttl = this.ttlFor(game);
        const committed = await this.redis
          .multi()
          .set(key, JSON.stringify(game), 'EX', ttl)
          .expire(this.pinKey(game.pin), ttl) // the PIN lives exactly as long as its game
          .exec();
        if (committed !== null) return result; // null means the key changed under us: read again and retry
      } catch (error) {
        await this.redis.unwatch().catch(() => undefined);
        throw error;
      }
    }
    throw new Error(`Game ${id} is changing too fast to update (gave up after ${MAX_ATTEMPTS} attempts)`);
  }

  async delete(id: string): Promise<void> {
    const game = await this.findById(id);
    if (game) await this.redis.del(this.pinKey(game.pin));
    await this.redis.del(this.gameKey(id));
  }

  async listIds(): Promise<string[]> {
    const ids: string[] = [];
    const start = `${this.prefix}game:`;
    // SCAN walks the keys a page at a time without blocking Redis (KEYS would stop it for everyone).
    const stream = this.redis.scanStream({ match: `${start}*`, count: 100 });
    for await (const keys of stream) for (const key of keys as string[]) ids.push(key.slice(start.length));
    return ids.sort();
  }
}
