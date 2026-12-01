import type { PlayerView } from '@/shared/protocol';
import type { ClientSocket, SessionStorageLike } from '@/store/socketMiddleware';
import { answerRequested, connectRequested, joinRequested, leaveRequested } from './actions';
import { PLAYER_SESSION_KEY } from './socketMiddleware';
import { makePlayerStore } from './store';

const view = (overrides: Partial<PlayerView> = {}): PlayerView => ({
  role: 'player',
  id: 'p1',
  phase: 'lobby',
  name: 'Ana',
  playerCount: 1,
  question: null,
  remainingMs: null,
  answered: false,
  reveal: null,
  score: 0,
  rank: null,
  leaderboard: [],
  ...overrides,
});

class FakeSocket implements ClientSocket {
  listeners = new Map<string, (payload?: unknown) => void>();
  sent: { event: string; payload: unknown }[] = [];
  replies = new Map<string, unknown>();
  on(event: string, listener: (payload?: unknown) => void) {
    this.listeners.set(event, listener);
  }
  emit(event: string, payload: unknown, ack: (reply: unknown) => void) {
    this.sent.push({ event, payload });
    ack(this.replies.get(event));
  }
  close() {}
  fire(event: string, payload?: unknown) {
    this.listeners.get(event)?.(payload);
  }
}

function memoryStorage(initial: Record<string, string> = {}): SessionStorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

function setup(saved?: { pin: string; playerToken: string }) {
  const socket = new FakeSocket();
  const storage = memoryStorage(saved ? { [PLAYER_SESSION_KEY]: JSON.stringify(saved) } : {});
  const store = makePlayerStore({ createSocket: () => socket, storage });
  store.dispatch(connectRequested());
  return { socket, storage, store };
}

describe('player socket middleware', () => {
  it('joins a game, keeps the secret for this tab and stores the first view', () => {
    const { socket, storage, store } = setup();
    socket.fire('connect');
    socket.replies.set('player:join', { ok: true, playerToken: 'secret', view: view() });

    store.dispatch(joinRequested({ pin: '123456', name: 'Ana' }));

    expect(socket.sent.at(-1)).toEqual({ event: 'player:join', payload: { pin: '123456', name: 'Ana' } });
    expect(store.getState().session).toEqual({ pin: '123456', playerToken: 'secret' });
    expect(store.getState().game.view?.name).toBe('Ana');
    expect(JSON.parse(storage.data[PLAYER_SESSION_KEY]!)).toEqual({ pin: '123456', playerToken: 'secret' });
  });

  it('shows the server message when joining fails, and keeps no secret', () => {
    const { socket, storage, store } = setup();
    socket.fire('connect');
    socket.replies.set('player:join', { ok: false, code: 'name-taken', message: 'That nickname is taken. Pick another one.' });

    store.dispatch(joinRequested({ pin: '123456', name: 'Ana' }));

    expect(store.getState().join).toEqual({ status: 'failed', message: 'That nickname is taken. Pick another one.' });
    expect(store.getState().session.pin).toBeNull();
    expect(storage.data[PLAYER_SESSION_KEY]).toBeUndefined();
  });

  it('rejoins with the saved secret whenever the connection opens (refresh, sleep, Wi-Fi drop)', () => {
    const { socket, store } = setup({ pin: '123456', playerToken: 'secret' });
    socket.replies.set('player:rejoin', { ok: true, view: view({ phase: 'question', answered: true }) });

    socket.fire('connect');

    expect(socket.sent).toEqual([{ event: 'player:rejoin', payload: { pin: '123456', playerToken: 'secret' } }]);
    expect(store.getState().game.view).toMatchObject({ phase: 'question', answered: true });
    expect(store.getState().session.playerToken).toBe('secret');
  });

  it('goes back to the join screen with an explanation when the saved secret is no longer accepted', () => {
    const { socket, storage, store } = setup({ pin: '123456', playerToken: 'old' });
    socket.replies.set('player:rejoin', { ok: false, code: 'unauthorized' });

    socket.fire('connect');

    expect(storage.data[PLAYER_SESSION_KEY]).toBeUndefined();
    expect(store.getState().game.view).toBeNull();
    expect(store.getState().join.message).toMatch(/no longer in that game/);
  });

  it('ignores corrupt saved data', () => {
    const socket = new FakeSocket();
    const store = makePlayerStore({ createSocket: () => socket, storage: memoryStorage({ [PLAYER_SESSION_KEY]: '{oops' }) });
    store.dispatch(connectRequested());

    socket.fire('connect');

    expect(socket.sent).toEqual([]);
  });

  it('applies every state the server pushes and notes when it arrived', () => {
    const { socket, store } = setup();
    const before = Date.now();

    socket.fire('state', view({ phase: 'question', remainingMs: 20_000 }));

    expect(store.getState().game.view?.phase).toBe('question');
    expect(store.getState().game.receivedAt).toBeGreaterThanOrEqual(before);
  });

  it('when the host removes the player: forgets the secret and says why', () => {
    const { socket, storage, store } = setup();
    socket.fire('connect');
    socket.replies.set('player:join', { ok: true, playerToken: 'secret', view: view() });
    store.dispatch(joinRequested({ pin: '123456', name: 'Ana' }));

    socket.fire('kicked');

    expect(store.getState().game.view).toBeNull();
    expect(store.getState().join.message).toBe('The host removed you from the game.');
    expect(storage.data[PLAYER_SESSION_KEY]).toBeUndefined();
  });

  it('sends an answer, and shows the reason when it is refused', () => {
    const { socket, store } = setup();
    socket.fire('connect');
    socket.replies.set('player:answer', { ok: false, code: 'too-late', message: 'Time is up for this question.' });

    store.dispatch(answerRequested({ choice: 2 }));

    expect(socket.sent.at(-1)).toEqual({ event: 'player:answer', payload: { choice: 2 } });
    expect(store.getState().game.answerError).toBe('Time is up for this question.');
  });

  it('clears an old answer error when a new phase arrives', () => {
    const { socket, store } = setup();
    socket.fire('connect');
    socket.replies.set('player:answer', { ok: false, message: 'Time is up for this question.' });
    store.dispatch(answerRequested({ choice: 2 }));

    socket.fire('state', view({ phase: 'reveal' }));

    expect(store.getState().game.answerError).toBeNull();
  });

  it('leaving clears everything so another game can be joined', () => {
    const { socket, storage, store } = setup();
    socket.fire('connect');
    socket.replies.set('player:join', { ok: true, playerToken: 'secret', view: view() });
    store.dispatch(joinRequested({ pin: '123456', name: 'Ana' }));

    store.dispatch(leaveRequested());

    expect(store.getState().session.pin).toBeNull();
    expect(store.getState().join).toEqual({ status: 'idle', message: null });
    expect(storage.data[PLAYER_SESSION_KEY]).toBeUndefined();
  });
});
