import { newGameRequested, nextRequested, quizSubmitted, resultsRequested, connectRequested } from './actions';
import { makeStore } from './store';
import { SESSION_STORAGE_KEY, type ClientSocket, type SessionStorageLike } from './socketMiddleware';
import type { HostView } from '@/shared/protocol';

const view = (overrides: Partial<HostView> = {}): HostView => ({
  role: 'host',
  pin: '123456',
  phase: 'lobby',
  locked: false,
  quizTitle: 'Space',
  question: null,
  remainingMs: null,
  answeredCount: 0,
  players: [],
  reveal: null,
  leaderboard: [],
  ...overrides,
});

/** A socket we control: we decide how the "server" answers each event. */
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
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => void (data[key] = value),
    removeItem: (key) => void delete data[key],
  };
}

function setup(saved?: { pin: string; hostToken: string }) {
  const socket = new FakeSocket();
  const storage = memoryStorage(saved ? { [SESSION_STORAGE_KEY]: JSON.stringify(saved) } : {});
  const store = makeStore({ createSocket: () => socket, storage });
  store.dispatch(connectRequested());
  return { socket, storage, store };
}

describe('socket middleware', () => {
  it('reports the connection going online and offline', () => {
    const { socket, store } = setup();

    socket.fire('connect');
    expect(store.getState().connection.status).toBe('online');
    socket.fire('disconnect');
    expect(store.getState().connection.status).toBe('offline');
  });

  it('creates a game, keeps the secret for this tab and stores the first view', () => {
    const { socket, storage, store } = setup();
    socket.fire('connect');
    socket.replies.set('host:create', { ok: true, pin: '123456', hostToken: 'secret', view: view() });

    store.dispatch(quizSubmitted({ quiz: { title: 'x' } }));

    expect(socket.sent.at(-1)).toEqual({ event: 'host:create', payload: { quiz: { title: 'x' } } });
    expect(store.getState().session).toEqual({ pin: '123456', hostToken: 'secret' });
    expect(store.getState().game.view?.pin).toBe('123456');
    expect(JSON.parse(storage.data[SESSION_STORAGE_KEY]!)).toEqual({ pin: '123456', hostToken: 'secret' });
  });

  it('keeps the list of problems when the server rejects the quiz, and creates no session', () => {
    const { socket, store } = setup();
    socket.fire('connect');
    socket.replies.set('host:create', { ok: false, message: 'This quiz file has problems.', problems: [{ path: 'title', message: 'Title is empty.' }] });

    store.dispatch(quizSubmitted({ quiz: {} }));

    expect(store.getState().import).toMatchObject({ status: 'failed', problems: [{ path: 'title', message: 'Title is empty.' }] });
    expect(store.getState().session.pin).toBeNull();
  });

  it('resumes the saved game when the connection (re)opens', () => {
    const { socket, store } = setup({ pin: '123456', hostToken: 'secret' });
    socket.replies.set('host:resume', { ok: true, view: view({ phase: 'question' }) });

    socket.fire('connect');

    expect(socket.sent).toEqual([{ event: 'host:resume', payload: { pin: '123456', hostToken: 'secret' } }]);
    expect(store.getState().game.view?.phase).toBe('question');
    expect(store.getState().session.hostToken).toBe('secret');
  });

  it('forgets the saved secret when the server no longer accepts it', () => {
    const { socket, storage, store } = setup({ pin: '123456', hostToken: 'old' });
    socket.replies.set('host:resume', { ok: false, code: 'unauthorized' });

    socket.fire('connect');

    expect(storage.data[SESSION_STORAGE_KEY]).toBeUndefined();
    expect(store.getState().game.view).toBeNull();
  });

  it('ignores a corrupt saved value', () => {
    const socket = new FakeSocket();
    const store = makeStore({ createSocket: () => socket, storage: memoryStorage({ [SESSION_STORAGE_KEY]: '{not json' }) });
    store.dispatch(connectRequested());

    socket.fire('connect');

    expect(socket.sent).toEqual([]);
    expect(store.getState().game.view).toBeNull();
  });

  it('applies every state the server pushes', () => {
    const { socket, store } = setup();

    socket.fire('state', view({ phase: 'reveal' }));

    expect(store.getState().game.view?.phase).toBe('reveal');
  });

  it('shows the server message when a command is refused', () => {
    const { socket, store } = setup();
    socket.fire('connect');
    socket.replies.set('host:next', { ok: false, message: 'Wait for at least one player to join.' });

    store.dispatch(nextRequested());

    expect(store.getState().game.error).toBe('Wait for at least one player to join.');
  });

  it('stores the results file when the server sends it', () => {
    const { socket, store } = setup();
    socket.fire('connect');
    socket.replies.set('host:result', { ok: true, result: { format: 'dotquiz.session-result' } });

    store.dispatch(resultsRequested());

    expect(store.getState().results.result).toEqual({ format: 'dotquiz.session-result' });
  });

  it('starts over: clears the secret, the game and the results', () => {
    const { socket, storage, store } = setup();
    socket.fire('connect');
    socket.replies.set('host:create', { ok: true, pin: '123456', hostToken: 'secret', view: view() });
    store.dispatch(quizSubmitted({ quiz: {} }));

    store.dispatch(newGameRequested());

    expect(storage.data[SESSION_STORAGE_KEY]).toBeUndefined();
    expect(store.getState().game.view).toBeNull();
    expect(store.getState().session.pin).toBeNull();
  });
});
