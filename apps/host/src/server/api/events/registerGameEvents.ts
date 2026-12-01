import type { Server, Socket } from 'socket.io';
import type { GameService, HostSession, PlayerSession } from '../../services/GameService';
import { RateLimiter, clientIp, type RateLimitResult } from '../middlewares/rateLimit';

type Session = HostSession | PlayerSession;
type Ack = (reply: unknown) => void;

const FORBIDDEN = { ok: false, code: 'forbidden', message: 'You are not allowed to do that.' } as const;
const BAD_REQUEST = { ok: false, code: 'bad-request', message: 'The request was not understood.' } as const;

const PAYLOAD_TOO_LARGE = { ok: false, code: 'payload-too-large', message: 'That message is too large.' } as const;

/** Biggest accepted message per event, in characters of JSON. Only a quiz file is big; the socket itself caps it at 512 KB. */
const CREATE_PAYLOAD_MAX = 512 * 1024;
const SMALL_PAYLOAD_MAX = 2 * 1024;

export interface HardeningOptions {
  /** Believe `x-forwarded-for` (only when a trusted proxy sits in front). */
  trustProxy?: boolean;
  /** Replaces console.error. Receives the event name and the error's class only, never a payload. */
  logError?: (event: string, errorName: string) => void;
  /** Tuning knobs, mainly so tests can use tiny limits. */
  limits?: Partial<{
    createPerHour: number;
    failedAttemptsPerMinute: number;
    joinsPerMinute: number;
    answersPer10s: number;
    hostCommandsPer10s: number;
  }>;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Connects socket events to the GameService. This layer only:
 *   1. checks the shape of what arrived,
 *   2. checks the SESSION kept on the socket (set only after a valid token), never anything the client claims,
 *   3. calls the service and sends fresh views to the right people,
 *   4. keeps one timer per game so intro and question end on time.
 *
 * Rooms: `host:<gameId>` holds the host's sockets, `player:<playerId>` holds one player's sockets.
 * Nobody receives another role's view, so a player cannot even listen to the host's data.
 */
export function registerGameEvents(
  io: Server,
  service: GameService,
  now: () => number = Date.now,
  options: HardeningOptions = {},
): { recover: () => Promise<number> } {
  const trustProxy = options.trustProxy ?? false;
  const logError = options.logError ?? ((event, errorName) => console.error(`[host] handler for ${event} failed (${errorName})`));
  const limits = {
    createPerHour: 20,
    // Wrong PINs, taken names and bad tokens all count. A whole class can share one IP, so leave room for typos.
    failedAttemptsPerMinute: 60,
    // A classroom shares one public IP, so this one is deliberately loose. It only stops floods.
    joinsPerMinute: 300,
    answersPer10s: 20,
    hostCommandsPer10s: 40,
    ...options.limits,
  };
  // Per IP:
  const createLimiter = new RateLimiter({ limit: limits.createPerHour, windowMs: 60 * 60_000, now });
  const failedLimiter = new RateLimiter({ limit: limits.failedAttemptsPerMinute, windowMs: 60_000, now });
  const joinLimiter = new RateLimiter({ limit: limits.joinsPerMinute, windowMs: 60_000, now });
  // Per socket (a socket id is never reused, so these keys are never shared):
  const answerLimiter = new RateLimiter({ limit: limits.answersPer10s, windowMs: 10_000, now });
  const commandLimiter = new RateLimiter({ limit: limits.hostCommandsPer10s, windowMs: 10_000, now });
  const limited = (result: Extract<RateLimitResult, { allowed: false }>) =>
    ({ ok: false, code: 'rate-limited', message: `Too many attempts. Try again in ${result.retryAfterSec}s.`, retryAfterSec: result.retryAfterSec }) as const;

  const timers = new Map<string, NodeJS.Timeout>();
  const liveSocketOfPlayer = new Map<string, string>();

  async function publish(gameId: string): Promise<void> {
    const timing = await service.timing(gameId);
    if (!timing) return;
    const hostSession: HostSession = { role: 'host', gameId };
    const hostView = await service.hostView(hostSession);
    if (hostView) io.to(`host:${gameId}`).emit('state', hostView);
    for (const playerId of timing.playerIds) {
      const view = await service.playerView({ role: 'player', gameId, playerId });
      if (view) io.to(`player:${playerId}`).emit('state', view);
    }
    schedule(gameId, timing.phaseEndsAt);
  }

  function schedule(gameId: string, phaseEndsAt: number | null): void {
    const existing = timers.get(gameId);
    if (existing) clearTimeout(existing);
    timers.delete(gameId);
    if (phaseEndsAt === null) return;
    const timer = setTimeout(
      () => {
        timers.delete(gameId);
        void service.tick(gameId).then(() => publish(gameId));
      },
      Math.max(0, phaseEndsAt - now()),
    );
    timer.unref();
    timers.set(gameId, timer);
  }

  function attach(socket: Socket, session: Session): void {
    for (const room of [...socket.rooms]) if (room !== socket.id) void socket.leave(room);
    socket.data.session = session;
    if (session.role === 'host') {
      void socket.join(`host:${session.gameId}`);
    } else {
      void socket.join(`player:${session.playerId}`);
      liveSocketOfPlayer.set(session.playerId, socket.id);
    }
  }

  /** After a restart: restart the timers of games that were running, so they carry on by themselves. */
  async function recover(): Promise<number> {
    const ids = await service.recoverAll();
    for (const gameId of ids) {
      const timing = await service.timing(gameId);
      if (timing) schedule(gameId, timing.phaseEndsAt);
    }
    return ids.length;
  }

  io.on('connection', (socket) => {
    /** Wraps a handler: ack must be a function, payload an object, and errors never crash the server. */
    const ip = clientIp(socket.handshake, trustProxy);
    const on = (event: string, handler: (payload: Record<string, unknown>, ack: Ack) => Promise<void>, maxPayload = SMALL_PAYLOAD_MAX) => {
      socket.on(event, (payload: unknown, ack?: Ack) => {
        if (typeof ack !== 'function') return;
        if (!isObject(payload)) return ack(BAD_REQUEST);
        if (JSON.stringify(payload).length > maxPayload) return ack(PAYLOAD_TOO_LARGE);
        handler(payload, ack).catch((error: unknown) => {
          // Log WHICH event failed and what kind of error. Never the payload: it can hold a whole quiz or a player's name.
          logError(event, error instanceof Error ? error.name : 'UnknownError');
          ack({ ok: false, code: 'server-error', message: 'Something went wrong.' });
        });
      });
    };
    /** Join, rejoin and resume all fail the same way when a secret is wrong. Count the failures per IP. */
    const guessable = async <T extends { ok: boolean }>(ack: Ack, run: () => Promise<T>): Promise<T | null> => {
      const blocked = failedLimiter.peek(ip);
      if (!blocked.allowed) {
        ack(limited(blocked));
        return null;
      }
      const result = await run();
      if (!result.ok) failedLimiter.hit(ip);
      return result;
    };
    const hostSession = (): HostSession | null => (socket.data.session?.role === 'host' ? socket.data.session : null);
    const playerSession = (): PlayerSession | null => (socket.data.session?.role === 'player' ? socket.data.session : null);

    // ── Getting a role: only by presenting a secret, never by choosing one ──
    on(
      'host:create',
      async ({ quiz }, ack) => {
        const attempt = createLimiter.hit(ip);
        if (!attempt.allowed) return ack(limited(attempt));
        const created = await service.createGame(quiz);
        if (!created.ok) return ack(created);
        attach(socket, created.session);
        ack({ ok: true, pin: created.pin, hostToken: created.hostToken, view: created.view });
        schedule(created.session.gameId, null);
      },
      CREATE_PAYLOAD_MAX,
    );

    on('host:resume', async ({ pin, hostToken }, ack) => {
      const resumed = await guessable(ack, () => service.resumeHost(pin, hostToken));
      if (!resumed) return;
      if (!resumed.ok) return ack(resumed);
      attach(socket, resumed.session);
      ack({ ok: true, view: resumed.view });
      await publish(resumed.session.gameId);
    });

    on('player:join', async ({ pin, name }, ack) => {
      const flood = joinLimiter.hit(ip);
      if (!flood.allowed) return ack(limited(flood));
      const joined = await guessable(ack, () => service.joinGame(pin, name));
      if (!joined) return;
      if (!joined.ok) return ack(joined);
      attach(socket, joined.session);
      ack({ ok: true, playerToken: joined.playerToken, view: joined.view });
      await publish(joined.session.gameId);
    });

    on('player:rejoin', async ({ pin, playerToken }, ack) => {
      const rejoined = await guessable(ack, () => service.rejoinPlayer(pin, playerToken));
      if (!rejoined) return;
      if (!rejoined.ok) return ack(rejoined);
      attach(socket, rejoined.session);
      ack({ ok: true, view: rejoined.view });
      await publish(rejoined.session.gameId);
    });

    // ── Host-only events ──
    const hostOnly = (event: string, run: (session: HostSession, payload: Record<string, unknown>) => Promise<unknown>) =>
      on(event, async (payload, ack) => {
        const session = hostSession();
        if (!session) return ack(FORBIDDEN);
        const attempt = commandLimiter.hit(socket.id);
        if (!attempt.allowed) return ack(limited(attempt));
        const reply = await run(session, payload);
        ack(reply);
        await publish(session.gameId);
      });

    hostOnly('host:next', (session) => service.next(session));
    hostOnly('host:lock', (session, { locked }) => service.setLocked(session, locked === true));
    hostOnly('host:kick', async (session, { playerId }) => {
      const reply = await service.kick(session, playerId);
      if (reply.ok && typeof playerId === 'string') {
        // Tell the removed player, so their phone goes back to the join screen instead of waiting forever.
        io.to(`player:${playerId}`).emit('kicked');
        io.in(`player:${playerId}`).socketsLeave(`player:${playerId}`);
      }
      return reply;
    });
    hostOnly('host:end', (session) => service.end(session));
    hostOnly('host:result', (session) => service.getResult(session));

    // ── Player-only events ──
    on('player:answer', async ({ choice }, ack) => {
      const session = playerSession();
      if (!session) return ack(FORBIDDEN);
      const attempt = answerLimiter.hit(socket.id);
      if (!attempt.allowed) return ack(limited(attempt));
      ack(await service.answer(session, choice));
      await publish(session.gameId);
    });

    socket.on('disconnect', () => {
      const session: Session | undefined = socket.data.session;
      if (session?.role !== 'player') return;
      // A refresh opens a new socket before the old one's disconnect arrives. Only the newest socket counts.
      if (liveSocketOfPlayer.get(session.playerId) !== socket.id) return;
      liveSocketOfPlayer.delete(session.playerId);
      void service.setConnected(session.gameId, session.playerId, false).then(() => publish(session.gameId));
    });
  });

  return { recover };
}
