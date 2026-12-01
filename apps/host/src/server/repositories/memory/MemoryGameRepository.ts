import type { GameRecord } from '../../domain/types';
import type { GameRepository } from '../GameRepository';

/**
 * Keeps games in this server's memory. Fine for one process and for tests; games are lost on restart.
 * It stores copies, never the caller's object, so it behaves like a real database
 * (a caller cannot change a stored game by accident).
 */
export class MemoryGameRepository implements GameRepository {
  private readonly games = new Map<string, GameRecord>();
  private readonly idByPin = new Map<string, string>();

  async create(game: GameRecord): Promise<void> {
    if (this.games.has(game.id)) throw new Error(`Game ${game.id} already exists`);
    if (this.idByPin.has(game.pin)) throw new Error(`PIN ${game.pin} is already in use`);
    this.games.set(game.id, structuredClone(game));
    this.idByPin.set(game.pin, game.id);
  }

  async findById(id: string): Promise<GameRecord | null> {
    const game = this.games.get(id);
    return game ? structuredClone(game) : null;
  }

  async findByPin(pin: string): Promise<GameRecord | null> {
    const id = this.idByPin.get(pin);
    return id ? this.findById(id) : null;
  }

  async update<T>(id: string, change: (game: GameRecord) => T): Promise<T | undefined> {
    const stored = this.games.get(id);
    if (!stored) return undefined;
    // Work on a copy and save it only if `change` did not throw, so a failed change leaves no half-done state.
    const draft = structuredClone(stored);
    const result = change(draft);
    this.games.set(id, draft);
    return result;
  }

  async delete(id: string): Promise<void> {
    const game = this.games.get(id);
    if (!game) return;
    this.idByPin.delete(game.pin);
    this.games.delete(id);
  }

  async listIds(): Promise<string[]> {
    return [...this.games.keys()];
  }
}
