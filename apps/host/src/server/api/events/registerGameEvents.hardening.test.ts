/** @jest-environment node */
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import type { Server } from 'socket.io';
import { createGameService, createSocketServer, isOriginAllowed, type SocketServerOptions } from '../../socket/createSocketServer';

const question = (n: number) => ({
  text: `Question number ${n}?`,
  options: [`first-${n}`, `second-${n}`, `third-${n}`, `fourth-${n}`],
  correct: 1,
  time: 20,
});
const quiz = (count = 2) => ({
  format: 'dotquiz.quiz',
  version: 1,
  title: 'Hardening',
  description: '',
  questions: Array.from({ length: count }, (_, i) => question(i + 1)),
});

describe('hardening', () => {
  let httpServer: HttpServer;
  let io: Server;
  let port: number;
  const clients: Socket[] = [];

  async function start(options: SocketServerOptions = {}, service = createGameService()) {
    httpServer = createServer();
    io = createSocketServer(httpServer, service, options);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
  }
  afterEach(async () => {
    clients.splice(0).forEach((c) => c.close());
    await io.close();
  });

  async function client(headers: Record<string, string> = {}): Promise<Socket> {
    const socket = connect(`http://localhost:${port}`, { transports: ['websocket'], forceNew: true, extraHeaders: headers });
    clients.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    return socket;
  }
  const call = (socket: Socket, event: string, payload: unknown = {}) => socket.timeout(3000).emitWithAck(event, payload);

  describe('payload size', () => {
    it('refuses a big message on small events but accepts a 30-question quiz on host:create', async () => {
      await start();
      const host = await client();

      const reply = await call(host, 'player:join', { pin: '123456', name: 'x'.repeat(5000) });
      expect(reply).toMatchObject({ ok: false, code: 'payload-too-large' });

      const created = await call(host, 'host:create', { quiz: quiz(30) });
      expect(created.ok).toBe(true);
    });
  });

  describe('rate limits', () => {
    it('limits host:create per IP and says when to retry', async () => {
      await start({ limits: { createPerHour: 2 } });
      const host = await client();

      expect((await call(host, 'host:create', { quiz: quiz() })).ok).toBe(true);
      expect((await call(host, 'host:create', { quiz: quiz() })).ok).toBe(true);
      const third = await call(host, 'host:create', { quiz: quiz() });

      expect(third).toMatchObject({ ok: false, code: 'rate-limited' });
      expect(third.retryAfterSec).toBeGreaterThan(0);
    });

    it('blocks an IP that keeps failing to join, even when it then sends the right PIN', async () => {
      await start({ limits: { failedAttemptsPerMinute: 3 } });
      const host = await client();
      const { pin } = await call(host, 'host:create', { quiz: quiz() });
      const guesser = await client();

      for (let i = 0; i < 3; i++) {
        expect(await call(guesser, 'player:join', { pin: '000000', name: 'Eve' })).toMatchObject({ ok: false });
      }
      expect(await call(guesser, 'player:join', { pin, name: 'Eve' })).toMatchObject({ ok: false, code: 'rate-limited' });
      expect(await call(guesser, 'host:resume', { pin, hostToken: 'guess' })).toMatchObject({ code: 'rate-limited' });
    });

    it('stops a join flood', async () => {
      await start({ limits: { joinsPerMinute: 2 } });
      const host = await client();
      const { pin } = await call(host, 'host:create', { quiz: quiz() });
      const crowd = await client();

      expect((await call(crowd, 'player:join', { pin, name: 'A' })).ok).toBe(true);
      expect((await call(crowd, 'player:join', { pin, name: 'B' })).ok).toBe(true);
      expect(await call(crowd, 'player:join', { pin, name: 'C' })).toMatchObject({ code: 'rate-limited' });
    });

    it('limits answers and host commands per socket', async () => {
      await start({ limits: { answersPer10s: 2, hostCommandsPer10s: 2 } });
      const host = await client();
      const { pin } = await call(host, 'host:create', { quiz: quiz() });
      const player = await client();
      await call(player, 'player:join', { pin, name: 'Ana' });

      await call(host, 'host:lock', { locked: true });
      await call(host, 'host:lock', { locked: false });
      expect(await call(host, 'host:lock', { locked: true })).toMatchObject({ code: 'rate-limited' });

      await call(player, 'player:answer', { choice: 0 });
      await call(player, 'player:answer', { choice: 0 });
      expect(await call(player, 'player:answer', { choice: 0 })).toMatchObject({ code: 'rate-limited' });
    });
  });

  describe('origin check', () => {
    it('decides by the Origin header', () => {
      expect(isOriginAllowed(undefined, 'host:3001', [])).toBe(true);
      expect(isOriginAllowed('http://host:3001', 'host:3001', [])).toBe(true);
      expect(isOriginAllowed('https://evil.example', 'host:3001', [])).toBe(false);
      expect(isOriginAllowed('https://quiz.example', 'host:3001', ['https://quiz.example'])).toBe(true);
      expect(isOriginAllowed('not a url', 'host:3001', [])).toBe(false);
    });

    it('refuses a browser page from another site and accepts the page itself', async () => {
      await start();
      await expect(client({ Origin: 'https://evil.example' })).rejects.toBeDefined();
      const own = await client({ Origin: `http://localhost:${port}` });
      expect(own.connected).toBe(true);
    });

    it('accepts an origin from the allow-list', async () => {
      await start({ allowedOrigins: ['https://quiz.example'] });
      expect((await client({ Origin: 'https://quiz.example' })).connected).toBe(true);
    });
  });

  describe('safe error logging', () => {
    it('logs the event and error class, never the payload, and tells the client nothing', async () => {
      const service = createGameService();
      jest.spyOn(service, 'joinGame').mockRejectedValue(new TypeError('boom with SECRET-NAME inside'));
      const logged: unknown[][] = [];
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation((...args) => void logged.push(args));
      await start({}, service);
      const socket = await client();

      const reply = await call(socket, 'player:join', { pin: '123456', name: 'SECRET-NAME' });

      expect(reply).toEqual({ ok: false, code: 'server-error', message: 'Something went wrong.' });
      const text = JSON.stringify(logged);
      expect(text).toContain('player:join');
      expect(text).toContain('TypeError');
      expect(text).not.toContain('SECRET-NAME');
      consoleSpy.mockRestore();
    });
  });

  describe('the imported quiz is never exposed early', () => {
    it('a player never receives the answer key or later questions while a question is open', async () => {
      await start();
      const host = await client();
      const { pin } = await call(host, 'host:create', { quiz: quiz(2) });
      const player = await client();
      const seen: string[] = [];
      player.on('state', (state: unknown) => seen.push(JSON.stringify(state)));
      const joined = await call(player, 'player:join', { pin, name: 'Ana' });
      seen.push(JSON.stringify(joined)); // the join reply carries a view too
      // A second player who never answers keeps the question open (when everyone has answered it ends early).
      await call(await client(), 'player:join', { pin, name: 'Ben' });

      await call(host, 'host:next'); // lobby -> intro
      await call(host, 'host:next'); // intro -> question
      await call(player, 'player:answer', { choice: 1 });
      await new Promise((resolve) => setTimeout(resolve, 150));

      const everything = seen.join('\n');
      expect(everything).toContain('first-1'); // the options of the open question ARE shown
      expect(everything).not.toContain('Question number 2'); // later questions are not
      expect(everything).not.toContain('first-2');
      expect(everything).not.toContain('"reveal":{'); // no answer key yet
      expect(everything).not.toContain('"correct"');
      expect(everything).not.toContain('"questions"');
    });
  });
});
