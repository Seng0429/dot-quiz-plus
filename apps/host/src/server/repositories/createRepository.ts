import { Redis } from 'ioredis';
import type { HostEnv } from '../config/env.schema';
import type { GameRepository } from './GameRepository';
import { MemoryGameRepository } from './memory/MemoryGameRepository';
import { RedisGameRepository } from './redis/RedisGameRepository';

export interface CreatedRepository {
  repo: GameRepository;
  /** Closes the connection, if there is one. */
  close: () => Promise<void>;
  /** For the start-up log. */
  description: string;
}

/** Picks where games live, from the validated environment. The only place that knows both options exist. */
export function createRepository(env: Pick<HostEnv, 'GAME_STORE' | 'REDIS_URL'>): CreatedRepository {
  if (env.GAME_STORE === 'memory') {
    return { repo: new MemoryGameRepository(), close: async () => undefined, description: 'memory (games are lost on restart)' };
  }
  const redis = new Redis(env.REDIS_URL);
  // Without a listener an unreachable Redis would crash the process with an unhandled "error" event.
  redis.on('error', (error) => console.error('[host] redis:', error.message));
  return {
    repo: new RedisGameRepository({ redis }),
    close: async () => void (await redis.quit()),
    description: `redis (${new URL(env.REDIS_URL).host})`,
  };
}
