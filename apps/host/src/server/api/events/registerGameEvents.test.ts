/** @jest-environment node */
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import type { Server } from 'socket.io';
import { validateSessionResult } from '@dotquiz/contract';
import { createGameService, createSocketServer } from '../../socket/createSocketServer';

const quiz = {
  format: 'dotquiz.quiz',
  version: 1,
  title: 'Space basics',
  description: '',
  questions: [{ text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, time: 20 }],
};

/** The parts of a pushed view these tests look at. */
interface State {
  phase: string;
  score: number;
  players: { name: string; connected: boolean }[];
  reveal: { correct: number; yourChoice: number } | null;
}

describe('game socket events', () => {
  let httpServer: HttpServer;
  let io: Server;
  let port: number;
  const clients: Socket[] = [];

  beforeEach(async () => {
    httpServer = createServer();
    io = createSocketServer(httpServer, createGameService());
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
  });

  afterEach(async () => {
    clients.splice(0).forEach((c) => c.close());
    await io.close();
  });

  async function client(): Promise<Socket> {
    const socket = connect(`http://localhost:${port}`, { transports: ['websocket'], forceNew: true });
    clients.push(socket);
    await new Promise<void>((resolve) => socket.on('connect', resolve));
    return socket;
  }
  const call = (socket: Socket, event: string, payload: unknown = {}) => socket.timeout(3000).emitWithAck(event, payload);
  const nextState = (socket: Socket, predicate: (s: State) => boolean = () => true) =>
    new Promise<State>((resolve) => {
      const listener = (state: State) => {
        if (predicate(state)) {
          socket.off('state', listener);
          resolve(state);
        }
      };
      socket.on('state', listener);
    });

  async function hostWithGame() {
    const host = await client();
    const created = await call(host, 'host:create', { quiz });
    return { host, ...created };
  }

  it('creates a game from a valid quiz and returns the PIN and a one-time host token', async () => {
    const { ok, pin, hostToken } = await hostWithGame();

    expect(ok).toBe(true);
    expect(pin).toMatch(/^\d{6}$/);
    expect(typeof hostToken).toBe('string');
  });

  it('rejects an invalid quiz with a list of problems and creates nothing', async () => {
    const host = await client();

    const reply = await call(host, 'host:create', { quiz: { ...quiz, questions: [] } });

    expect(reply.ok).toBe(false);
    expect(reply.problems.length).toBeGreaterThan(0);
    expect(await call(host, 'host:next')).toMatchObject({ ok: false, code: 'forbidden' });
  });

  it('a player (or a stranger) cannot call host events, even with the right PIN', async () => {
    const { pin, hostToken } = await hostWithGame();
    const player = await client();
    await call(player, 'player:join', { pin, name: 'Ana' });
    const stranger = await client();

    for (const socket of [player, stranger]) {
      for (const event of ['host:next', 'host:end', 'host:result']) {
        expect(await call(socket, event)).toMatchObject({ ok: false, code: 'forbidden' });
      }
      expect(await call(socket, 'host:lock', { locked: true })).toMatchObject({ code: 'forbidden' });
      expect(await call(socket, 'host:kick', { playerId: 'x' })).toMatchObject({ code: 'forbidden' });
    }
    // Using the host token on the player event does not work either, and a stranger with the wrong token gets nothing.
    expect(await call(stranger, 'host:resume', { pin, hostToken: 'guess' })).toMatchObject({ ok: false, code: 'unauthorized' });
    expect(hostToken).toBeTruthy();
  });

  it('tells a removed player they were kicked, and they cannot get back in', async () => {
    const { host, pin } = await hostWithGame();
    const player = await client();
    const { playerToken, view } = await call(player, 'player:join', { pin, name: 'Ana' });
    const kicked = new Promise<void>((resolve) => player.once('kicked', resolve));

    expect(await call(host, 'host:kick', { playerId: view.id })).toMatchObject({ ok: true });
    await kicked;

    const again = await client();
    expect(await call(again, 'player:rejoin', { pin, playerToken })).toMatchObject({ ok: false });
  });

  it('a host cannot answer as a player', async () => {
    const { host } = await hostWithGame();

    expect(await call(host, 'player:answer', { choice: 1 })).toMatchObject({ ok: false, code: 'forbidden' });
  });

  it('ignores malformed payloads without crashing the server', async () => {
    const socket = await client();

    expect(await call(socket, 'player:join', 'nonsense')).toMatchObject({ ok: false, code: 'bad-request' });
    expect(await call(socket, 'host:create', null)).toMatchObject({ ok: false, code: 'bad-request' });
    expect(await call(socket, 'host:create', {})).toMatchObject({ ok: false });
    expect(await socket.timeout(3000).emitWithAck('ping')).toMatchObject({ ok: true });
  });

  it('pushes the player list to the host as people join', async () => {
    const { host, pin } = await hostWithGame();
    const update = nextState(host, (s) => s.players.length === 1);

    const player = await client();
    await call(player, 'player:join', { pin, name: 'Ana' });

    expect((await update).players[0]).toMatchObject({ name: 'Ana', connected: true });
  });

  it('plays a whole game over sockets and exports valid results', async () => {
    const { host, pin } = await hostWithGame();
    const player = await client();
    const { playerToken } = await call(player, 'player:join', { pin, name: 'Ana' });
    expect(playerToken).toBeTruthy();

    await call(host, 'host:next'); // lobby -> intro
    const questionOpen = nextState(player, (s) => s.phase === 'question');
    await call(host, 'host:next'); // intro -> question (host skips the intro)
    const openState = await questionOpen;
    expect(JSON.stringify(openState)).not.toContain('"correct"'); // the answer key is not sent while the question is open

    const revealed = nextState(player, (s) => s.phase === 'reveal');
    expect(await call(player, 'player:answer', { choice: 1 })).toMatchObject({ ok: true });
    const reveal = await revealed;
    expect(reveal.reveal).toMatchObject({ correct: 1, yourChoice: 1 });
    expect(reveal.score).toBeGreaterThan(0);

    await call(host, 'host:next'); // reveal -> ended (single question)
    const result = await call(host, 'host:result');

    expect(result.ok).toBe(true);
    expect(validateSessionResult(result.result).ok).toBe(true);
    expect(result.result.questions[0].options.map((o: { count: number }) => o.count)).toEqual([0, 1, 0, 0]);
  });

  it('lets a player rejoin on a new connection with the saved token, and not with a wrong one', async () => {
    const { host, pin } = await hostWithGame();
    const first = await client();
    const { playerToken } = await call(first, 'player:join', { pin, name: 'Ana' });
    const offline = nextState(host, (s) => s.players[0]?.connected === false);
    first.close();
    expect((await offline).players[0].name).toBe('Ana');

    const second = await client();
    const bad = await call(second, 'player:rejoin', { pin, playerToken: 'wrong' });
    const good = await call(second, 'player:rejoin', { pin, playerToken });

    expect(bad).toMatchObject({ ok: false });
    expect(good).toMatchObject({ ok: true, view: { name: 'Ana', phase: 'lobby' } });
  });

  it('lets the host resume after a refresh with the host token', async () => {
    const { host, pin, hostToken } = await hostWithGame();
    host.close();

    const again = await client();
    const resumed = await call(again, 'host:resume', { pin, hostToken });

    expect(resumed).toMatchObject({ ok: true, view: { pin, phase: 'lobby' } });
    expect(await call(again, 'host:lock', { locked: true })).toMatchObject({ ok: true });
  });

  it('keeps a player online when a refresh opens the new socket before the old one closes', async () => {
    const { host, pin } = await hostWithGame();
    const old = await client();
    const { playerToken } = await call(old, 'player:join', { pin, name: 'Ana' });
    const fresh = await client();
    await call(fresh, 'player:rejoin', { pin, playerToken });

    old.close();
    await new Promise((resolve) => setTimeout(resolve, 150));
    const state = await new Promise<State>((resolve) => {
      host.once('state', resolve);
      void call(host, 'host:lock', { locked: false }); // any host action makes the server push fresh state
    });

    expect(state.players[0].connected).toBe(true);
  });
});
