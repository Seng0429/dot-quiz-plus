import type { GameRecord } from '../domain/types';

/**
 * Where live games are kept. The service only knows this interface, so the in-memory version
 * (Phase 2) and the Redis version (Phase 5) are interchangeable.
 *
 * `update` is the important method: it runs `change` on the latest copy of the game and saves the
 * result as one step. Nothing else can change the game in between. (Memory: JavaScript runs `change`
 * without interruption. Redis: a transaction or Lua script.) That is how "close the question exactly
 * once" stays true even when the timer and the last answer arrive together.
 */
export interface GameRepository {
  create(game: GameRecord): Promise<void>;
  findById(id: string): Promise<GameRecord | null>;
  findByPin(pin: string): Promise<GameRecord | null>;
  /** Returns undefined when the game does not exist. `change` must be synchronous. */
  update<T>(id: string, change: (game: GameRecord) => T): Promise<T | undefined>;
  delete(id: string): Promise<void>;
  /** Ids of every game that still exists. Used once at start-up to pick up games after a restart. */
  listIds(): Promise<string[]>;
}
