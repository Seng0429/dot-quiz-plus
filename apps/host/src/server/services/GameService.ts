import { validateQuiz, type Problem, type SessionResult } from '@dotquiz/contract';
import {
  advancePhase,
  allAnswered,
  applyOutcome,
  buildSessionResult,
  describeAdvanceFailure,
  emptyStats,
  introDurationMs,
  rankPlayers,
  scoreAnswer,
  summarizeQuestion,
  tallyAnswers,
} from '@dotquiz/game-engine';
import { checkPlayerName, nameKey } from '../domain/names';
import { generatePin, generateToken, hashToken, tokenMatches } from '../domain/tokens';
import type { GameRecord } from '../domain/types';
import { toHostView, toPlayerView, type HostView, type PlayerView } from '../domain/views';
import type { GameRepository } from '../repositories/GameRepository';

export interface GameServiceDeps {
  repo: GameRepository;
  /** Epoch milliseconds. Passed in so tests control time. */
  now: () => number;
  randomInt: (maxExclusive: number) => number;
  newId: () => string;
}

export const MAX_PLAYERS = 200;

export type Failure<Code extends string = string> = { ok: false; code: Code; message: string };
const fail = <Code extends string>(code: Code, message: string): Failure<Code> => ({ ok: false, code, message });

const NOT_FOUND = fail('not-found', 'That game was not found. Check the code.');
const BAD_TOKEN = fail('unauthorized', 'You are not allowed to do that.');

export interface HostSession {
  role: 'host';
  gameId: string;
}
export interface PlayerSession {
  role: 'player';
  gameId: string;
  playerId: string;
}

/**
 * The rules of running a game, on top of a repository. It knows nothing about sockets or HTTP.
 * Every change goes through `repo.update`, so each step is applied as one unit.
 *
 * Who may call what is NOT decided here by URL or by an id someone sends. A caller gets a
 * HostSession or PlayerSession only by presenting a valid secret token (create/resume/join/rejoin),
 * and the socket layer keeps that session and passes it to every later call.
 */
export class GameService {
  constructor(private readonly deps: GameServiceDeps) {}

  // ── Creating, joining and getting back in ───────────────────────────

  async createGame(
    quizInput: unknown,
  ): Promise<{ ok: true; pin: string; hostToken: string; session: HostSession; view: HostView } | { ok: false; code: 'invalid-quiz'; message: string; problems: Problem[] }> {
    const validation = validateQuiz(quizInput);
    if (!validation.ok) {
      return { ok: false, code: 'invalid-quiz', message: 'This quiz file has problems.', problems: validation.problems };
    }
    const hostToken = generateToken();
    const now = this.deps.now();
    const game: GameRecord = {
      id: this.deps.newId(),
      pin: await this.freePin(),
      quiz: validation.quiz,
      hostTokenHash: hashToken(hostToken),
      phase: 'lobby',
      questionIndex: -1,
      phaseStartedAt: now,
      phaseEndsAt: null,
      locked: false,
      createdAt: now,
      startedAt: null,
      endedAt: null,
      players: {},
      answers: {},
      previousRanks: {},
      summaries: [],
    };
    await this.deps.repo.create(game);
    return { ok: true, pin: game.pin, hostToken, session: { role: 'host', gameId: game.id }, view: toHostView(game, this.deps.now()) };
  }

  async resumeHost(pin: unknown, hostToken: unknown) {
    const game = await this.find(pin);
    if (!game || !tokenMatches(hostToken, game.hostTokenHash)) return BAD_TOKEN;
    return { ok: true as const, session: { role: 'host', gameId: game.id } satisfies HostSession, view: toHostView(game, this.deps.now()) };
  }

  async joinGame(pin: unknown, nameInput: unknown) {
    const checked = checkPlayerName(nameInput);
    if (!checked.ok) return fail('bad-name', checked.message);
    const game = await this.find(pin);
    if (!game) return NOT_FOUND;

    const playerToken = generateToken();
    const playerId = this.deps.newId();
    const outcome = await this.deps.repo.update(game.id, (g) => {
      if (g.phase === 'ended') return fail('ended', 'This game has already finished.');
      if (g.locked) return fail('locked', 'This game is not accepting new players.');
      const players = Object.values(g.players);
      if (players.length >= MAX_PLAYERS) return fail('full', 'This game is full.');
      if (players.some((p) => nameKey(p.name) === nameKey(checked.name))) {
        return fail('name-taken', 'That nickname is taken. Pick another one.');
      }
      g.players[playerId] = { id: playerId, name: checked.name, tokenHash: hashToken(playerToken), connected: true, stats: emptyStats(), lastOutcome: null };
      return null;
    });
    if (outcome === undefined) return NOT_FOUND;
    if (outcome) return outcome;
    const view = await this.playerView({ role: 'player', gameId: game.id, playerId });
    return { ok: true as const, playerToken, session: { role: 'player', gameId: game.id, playerId } satisfies PlayerSession, view };
  }

  async rejoinPlayer(pin: unknown, playerToken: unknown) {
    const game = await this.find(pin);
    if (!game) return BAD_TOKEN;
    const player = Object.values(game.players).find((p) => tokenMatches(playerToken, p.tokenHash));
    if (!player) return BAD_TOKEN;
    const session: PlayerSession = { role: 'player', gameId: game.id, playerId: player.id };
    await this.deps.repo.update(game.id, (g) => {
      const p = g.players[player.id];
      if (p) p.connected = true;
    });
    const view = await this.playerView(session);
    return view ? { ok: true as const, session, view } : BAD_TOKEN;
  }

  // ── Host actions ────────────────────────────────────────────────────

  /** Start, skip ahead, or move to the next step. What happens depends on the current phase. */
  async next(session: HostSession) {
    return this.change(session.gameId, (g) => {
      const step = this.step(g);
      return step.ok ? { ok: true as const } : fail('cannot-advance', step.message);
    });
  }

  async setLocked(session: HostSession, locked: boolean) {
    return this.change(session.gameId, (g) => {
      g.locked = Boolean(locked);
      return { ok: true as const };
    });
  }

  async kick(session: HostSession, playerId: unknown) {
    return this.change(session.gameId, (g) => {
      if (typeof playerId !== 'string' || !(playerId in g.players)) return fail('no-such-player', 'That player is not in the game.');
      delete g.players[playerId];
      delete g.answers[playerId];
      this.closeIfEveryoneAnswered(g);
      return { ok: true as const };
    });
  }

  /** Ends the game now. A question still running is not counted. */
  async end(session: HostSession) {
    return this.change(session.gameId, (g) => {
      if (g.phase === 'ended') return fail('already-ended', 'The game has already finished.');
      this.finish(g);
      return { ok: true as const };
    });
  }

  /** The results file, once the game is over. */
  async getResult(session: HostSession): Promise<{ ok: true; result: SessionResult } | Failure> {
    const game = await this.deps.repo.findById(session.gameId);
    if (!game) return NOT_FOUND;
    if (game.phase !== 'ended' || game.endedAt === null) return fail('not-finished', 'The results are ready when the game ends.');
    return {
      ok: true,
      result: buildSessionResult({
        gameId: game.id,
        quizTitle: game.quiz.title,
        startedAt: game.startedAt ?? game.createdAt,
        endedAt: game.endedAt,
        questions: game.summaries,
        players: Object.values(game.players).map((p) => ({ id: p.id, name: p.name, stats: p.stats })),
      }),
    };
  }

  // ── Player actions ──────────────────────────────────────────────────

  async answer(session: PlayerSession, choice: unknown) {
    const now = this.deps.now();
    return this.change(session.gameId, (g) => {
      const player = g.players[session.playerId];
      if (!player) return fail('unauthorized', 'You are no longer in this game.');
      if (g.phase !== 'question' || g.phaseEndsAt === null) return fail('not-open', 'No question is open right now.');
      if (now >= g.phaseEndsAt) return fail('too-late', 'Time is up for this question.');
      const question = g.quiz.questions[g.questionIndex];
      if (!question || typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= question.options.length) {
        return fail('bad-choice', 'That is not one of the answers.');
      }
      if (session.playerId in g.answers) return fail('already-answered', 'You already answered.');
      g.answers[session.playerId] = { choice, elapsedMs: now - g.phaseStartedAt };
      this.closeIfEveryoneAnswered(g);
      return { ok: true as const };
    });
  }

  /** Called by the socket layer when a player's connection drops or comes back. */
  async setConnected(gameId: string, playerId: string, connected: boolean): Promise<void> {
    await this.deps.repo.update(gameId, (g) => {
      const player = g.players[playerId];
      if (!player) return;
      player.connected = connected;
      this.closeIfEveryoneAnswered(g);
    });
  }

  // ── Start-up ────────────────────────────────────────────────────────

  /**
   * After a server restart: the games are still in the store, but every socket is gone. Mark everyone offline
   * (they come back by themselves with their saved token and flip to online) and return the games that still
   * have something to do, so the caller can restart their timers.
   */
  async recoverAll(): Promise<string[]> {
    const live: string[] = [];
    for (const id of await this.deps.repo.listIds()) {
      const phase = await this.deps.repo.update(id, (g) => {
        for (const player of Object.values(g.players)) player.connected = false;
        return g.phase;
      });
      if (phase !== undefined && phase !== 'ended') live.push(id);
    }
    return live;
  }

  // ── Time ────────────────────────────────────────────────────────────

  /**
   * Moves on if the current phase has run out of time. Safe to call at any moment and any number of
   * times: it checks inside the same atomic step, so a late timer or a duplicate does nothing.
   */
  async tick(gameId: string): Promise<boolean> {
    const now = this.deps.now();
    const moved = await this.deps.repo.update(gameId, (g) => {
      if (g.phaseEndsAt === null || now < g.phaseEndsAt) return false;
      return this.step(g).ok;
    });
    return moved === true;
  }

  // ── Reading ─────────────────────────────────────────────────────────

  async hostView(session: HostSession): Promise<HostView | null> {
    const game = await this.deps.repo.findById(session.gameId);
    return game ? toHostView(game, this.deps.now()) : null;
  }

  async playerView(session: PlayerSession): Promise<PlayerView | null> {
    const game = await this.deps.repo.findById(session.gameId);
    const player = game?.players[session.playerId];
    return game && player ? toPlayerView(game, player, this.deps.now()) : null;
  }

  /** For the socket layer: when to schedule the next `tick`, and who should receive updates. */
  async timing(gameId: string): Promise<{ phaseEndsAt: number | null; playerIds: string[] } | null> {
    const game = await this.deps.repo.findById(gameId);
    return game ? { phaseEndsAt: game.phaseEndsAt, playerIds: Object.keys(game.players) } : null;
  }

  // ── Internals (each runs inside one atomic repo.update) ─────────────

  private async find(pin: unknown): Promise<GameRecord | null> {
    if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) return null;
    return this.deps.repo.findByPin(pin);
  }

  private async freePin(): Promise<string> {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const pin = generatePin(this.deps.randomInt);
      if (!(await this.deps.repo.findByPin(pin))) return pin;
    }
    throw new Error('Could not find a free game code');
  }

  private async change<T>(gameId: string, change: (game: GameRecord) => T): Promise<T | typeof NOT_FOUND> {
    const result = await this.deps.repo.update(gameId, change);
    return result === undefined ? NOT_FOUND : result;
  }

  private step(g: GameRecord): { ok: true } | { ok: false; message: string } {
    const now = this.deps.now();
    const total = g.quiz.questions.length;
    const next = advancePhase(g.phase, { isLastQuestion: g.questionIndex >= total - 1, playerCount: Object.keys(g.players).length });
    if (!next.ok) return { ok: false, message: describeAdvanceFailure(next.reason) };

    if (g.phase === 'question') this.scoreQuestion(g);
    if (g.phase === 'lobby') g.startedAt = now;
    if (next.phase === 'intro') g.questionIndex += 1;

    g.phase = next.phase;
    g.phaseStartedAt = now;
    g.phaseEndsAt = null;
    const question = g.quiz.questions[g.questionIndex];
    if (next.phase === 'intro' && question) {
      g.phaseEndsAt = now + introDurationMs(question.text);
    } else if (next.phase === 'question' && question) {
      g.answers = {};
      g.phaseEndsAt = now + question.time * 1000;
    } else if (next.phase === 'ended') {
      g.endedAt = now;
    }
    return { ok: true };
  }

  /** Scores everyone for the question that just closed and keeps its option counts for the results file. */
  private scoreQuestion(g: GameRecord): void {
    const question = g.quiz.questions[g.questionIndex];
    if (!question) return;
    const players = Object.values(g.players);

    g.previousRanks = Object.fromEntries(rankPlayers(players.map((p) => ({ id: p.id, name: p.name, score: p.stats.score }))).map((row) => [row.id, row.rank]));

    for (const player of players) {
      const answer = g.answers[player.id];
      const outcome = scoreAnswer({
        correct: answer !== undefined && answer.choice === question.correct,
        elapsedMs: answer?.elapsedMs ?? 0,
        totalMs: question.time * 1000,
        streakBefore: player.stats.streak,
      });
      player.stats = applyOutcome(player.stats, outcome);
      player.lastOutcome = outcome;
    }

    const answered = players.flatMap((p) => (g.answers[p.id] ? [g.answers[p.id]!] : []));
    const tally = tallyAnswers(answered.map((a) => a.choice), question.options.length, players.length);
    g.summaries[g.questionIndex] = summarizeQuestion({
      number: g.questionIndex + 1,
      question,
      ...tally,
      responseTimesMs: answered.map((a) => a.elapsedMs),
      playerCount: players.length,
    });
  }

  private closeIfEveryoneAnswered(g: GameRecord): void {
    if (g.phase !== 'question') return;
    const connected = Object.values(g.players).filter((p) => p.connected).map((p) => p.id);
    if (allAnswered(connected, new Set(Object.keys(g.answers)))) this.step(g);
  }

  private finish(g: GameRecord): void {
    const now = this.deps.now();
    g.phase = 'ended';
    g.phaseStartedAt = now;
    g.phaseEndsAt = null;
    g.endedAt = now;
  }
}
