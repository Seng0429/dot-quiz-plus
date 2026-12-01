/** @jest-environment node */
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomInt, randomUUID } from 'node:crypto';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { MemoryGameRepository } from '../../repositories/memory/MemoryGameRepository';
import { GameService } from '../../services/GameService';
import { registerGameEvents } from './registerGameEvents';

const quiz = {
  format: 'dotquiz.quiz',
  version: 1,
  title: 'Space basics',
  description: '',
  questions: [
    { text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, time: 20 },
    { text: 'How many moons does Earth have?', options: ['0', '1', '2'], correct: 1, time: 20 },
  ],
};

/**
 * A "server" is an HTTP server + Socket.IO + a GameService. Two of them sharing one repository is what a
 * restart looks like when games live in a store outside the process (Redis in real life).
 */
async function startServer(repo: MemoryGameRepository, clock: { now: number }) {
  const httpServer: HttpServer = createServer();
  const io = new Server(httpServer);
  const service = new GameService({ repo, now: () => clock.now, randomInt, newId: randomUUID });
  const events = registerGameEvents(io, service, () => clock.now);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const port = (httpServer.address() as AddressInfo).port;
  return { io, events, port, stop: () => io.close() };
}

describe('a server restart in the middle of a game', () => {
  const clients: Socket[] = [];
  const open = async (port: number) => {
    const socket = connect(`http://localhost:${port}`, { transports: ['websocket'], forceNew: true });
    clients.push(socket);
    await new Promise<void>((resolve) => socket.on('connect', resolve));
    return socket;
  };
  const call = (socket: Socket, event: string, payload: unknown = {}) => socket.timeout(3000).emitWithAck(event, payload);
  afterEach(() => clients.splice(0).forEach((c) => c.close()));

  it('keeps the game: host and player come back with their tokens and carry on', async () => {
    const repo = new MemoryGameRepository();
    const clock = { now: 1_000_000 };
    const before = await startServer(repo, clock);
    const host = await open(before.port);
    const { pin, hostToken } = await call(host, 'host:create', { quiz });
    const player = await open(before.port);
    const { playerToken } = await call(player, 'player:join', { pin, name: 'Ana' });
    await call(host, 'host:next');
    await call(host, 'host:next'); // question 1 is open
    await before.stop(); // the server goes away

    const after = await startServer(repo, clock);
    expect(await after.events.recover()).toBe(1);
    const host2 = await open(after.port);
    const resumed = await call(host2, 'host:resume', { pin, hostToken });
    const player2 = await open(after.port);
    const rejoined = await call(player2, 'player:rejoin', { pin, playerToken });

    expect(resumed).toMatchObject({ ok: true, view: { phase: 'question' } });
    expect(rejoined).toMatchObject({ ok: true, view: { phase: 'question', name: 'Ana', answered: false } });
    expect(await call(player2, 'player:answer', { choice: 1 })).toMatchObject({ ok: true });
    const result = await call(host2, 'host:end').then(() => call(host2, 'host:result'));
    expect(result.ok).toBe(true);
    await after.stop();
  });

  it('marks players offline until they come back, so nobody waits for a phone that is gone', async () => {
    const repo = new MemoryGameRepository();
    const clock = { now: 1_000_000 };
    const before = await startServer(repo, clock);
    const host = await open(before.port);
    const { pin, hostToken } = await call(host, 'host:create', { quiz });
    const player = await open(before.port);
    const { playerToken } = await call(player, 'player:join', { pin, name: 'Ana' });
    await before.stop();

    const after = await startServer(repo, clock);
    await after.events.recover();
    const host2 = await open(after.port);
    const offline = await call(host2, 'host:resume', { pin, hostToken });
    expect(offline.view.players[0]).toMatchObject({ name: 'Ana', connected: false });

    const online = new Promise<{ players: { connected: boolean }[] }>((resolve) => host2.on('state', (s) => s.players[0]?.connected && resolve(s)));
    const player2 = await open(after.port);
    await call(player2, 'player:rejoin', { pin, playerToken });

    expect((await online).players[0]!.connected).toBe(true);
    await after.stop();
  });

  it('restarts the timer: a question that ran out while the server was down closes at once', async () => {
    const repo = new MemoryGameRepository();
    const clock = { now: 1_000_000 };
    const before = await startServer(repo, clock);
    const host = await open(before.port);
    const { pin, hostToken } = await call(host, 'host:create', { quiz });
    const player = await open(before.port);
    await call(player, 'player:join', { pin, name: 'Ana' });
    await call(host, 'host:next');
    await call(host, 'host:next'); // question open for 20 s
    await before.stop();

    clock.now += 60_000; // the server was down for a minute
    const after = await startServer(repo, clock);
    const host2 = await open(after.port);
    const closed = new Promise<{ phase: string }>((resolve) => host2.on('state', (s) => s.phase === 'reveal' && resolve(s)));
    await after.events.recover();
    await call(host2, 'host:resume', { pin, hostToken });

    expect((await closed).phase).toBe('reveal');
    await after.stop();
  });

  it('does not bring back games that already ended, and does not recover an empty store', async () => {
    const repo = new MemoryGameRepository();
    const clock = { now: 1_000_000 };
    const before = await startServer(repo, clock);
    const host = await open(before.port);
    await call(host, 'host:create', { quiz });
    await call(host, 'host:end');
    await before.stop();

    const after = await startServer(repo, clock);

    expect(await after.events.recover()).toBe(0);
    await after.stop();
    const empty = await startServer(new MemoryGameRepository(), clock);
    expect(await empty.events.recover()).toBe(0);
    await empty.stop();
  });
});
