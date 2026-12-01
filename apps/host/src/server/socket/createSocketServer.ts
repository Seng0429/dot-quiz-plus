import { randomInt, randomUUID } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { registerGameEvents, type HardeningOptions } from '../api/events/registerGameEvents';
import type { GameRepository } from '../repositories/GameRepository';
import { MemoryGameRepository } from '../repositories/memory/MemoryGameRepository';
import { GameService } from '../services/GameService';

/** The real wiring. Pass a repository (memory or Redis); with none, games live in memory. */
export function createGameService(repo: GameRepository = new MemoryGameRepository()): GameService {
  return new GameService({ repo, now: Date.now, randomInt, newId: randomUUID });
}

/**
 * Creates the Socket.IO server on top of an existing HTTP server and registers the game events.
 * `ping` stays as a cheap "is the live connection working" check.
 */
export interface SocketServerOptions extends HardeningOptions {
  /** Browser origins allowed in addition to the page's own host, e.g. ['https://quiz.example.com']. */
  allowedOrigins?: string[];
}

/**
 * Browsers always send an Origin header on a WebSocket handshake. A page on another site (evil.example)
 * could open a connection to this server from a visitor's browser, so we only accept origins whose host
 * matches the Host header, or that are in the allow-list. Requests with no Origin (curl, tests, native apps)
 * are not browsers, so there is no visitor to protect, and they are still covered by the rate limits.
 */
export function isOriginAllowed(origin: string | undefined, host: string | undefined, allowed: string[]): boolean {
  if (!origin) return true;
  if (allowed.includes(origin)) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function createSocketServer(
  httpServer: HttpServer,
  service: GameService = createGameService(),
  options: SocketServerOptions = {},
): Server {
  const io = new Server(httpServer, {
    // A quiz file is small. Refuse anything bigger than this before it reaches any code.
    maxHttpBufferSize: 512 * 1024,
    allowRequest: (req, callback) => {
      const ok = isOriginAllowed(req.headers.origin, req.headers.host, options.allowedOrigins ?? []);
      callback(ok ? null : 'origin not allowed', ok);
    },
  });

  io.on('connection', (socket) => {
    socket.on('ping', (ack?: (reply: { ok: true; time: number }) => void) => {
      if (typeof ack === 'function') ack({ ok: true, time: Date.now() });
    });
  });

  // Games that were running before a restart carry on: their timers restart and players rejoin with their saved token.
  registerGameEvents(io, service, Date.now, options)
    .recover()
    .then((count) => count > 0 && console.log(`[host] picked up ${count} running game${count === 1 ? '' : 's'}`))
    .catch((error) => console.error('[host] could not recover games', error));
  return io;
}
