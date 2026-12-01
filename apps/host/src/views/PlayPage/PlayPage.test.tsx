import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import type { PlayerView } from '@/shared/protocol';
import type { ClientSocket } from '@/store/socketMiddleware';
import { PLAYER_SESSION_KEY } from '@/playerStore/socketMiddleware';
import { makePlayerStore } from '@/playerStore/store';
import { PlayPage } from './PlayPage';

const question = { number: 1, total: 2, text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], timeSeconds: 20 };
const base: PlayerView = {
  role: 'player',
  id: 'p1',
  phase: 'lobby',
  name: 'Ana',
  playerCount: 3,
  question: null,
  remainingMs: null,
  answered: false,
  reveal: null,
  score: 0,
  rank: null,
  leaderboard: [],
};

class FakeServer implements ClientSocket {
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
    act(() => this.listeners.get(event)?.(payload));
  }
}

function renderPage(server = new FakeServer(), saved?: object, initialPin?: string) {
  const storage = new Map<string, string>(saved ? [[PLAYER_SESSION_KEY, JSON.stringify(saved)]] : []);
  const store = makePlayerStore({
    createSocket: () => server,
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v), removeItem: (k) => void storage.delete(k) },
  });
  render(
    <Provider store={store}>
      <PlayPage initialPin={initialPin} />
    </Provider>,
  );
  server.fire('connect');
  return { server, storage };
}

async function joinAs(name: string, pin = '123456') {
  await userEvent.type(screen.getByLabelText('Game code'), pin);
  await userEvent.type(screen.getByLabelText('Nickname'), name);
  await userEvent.click(screen.getByRole('button', { name: 'Join' }));
}

describe('PlayPage', () => {
  it('joins from the QR link with the code already filled in', async () => {
    const server = new FakeServer();
    server.replies.set('player:join', { ok: true, playerToken: 't', view: base });
    renderPage(server, undefined, '123456');

    await userEvent.type(screen.getByLabelText('Nickname'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));

    expect(await screen.findByRole('heading', { name: "You're in!" })).toBeInTheDocument();
    expect(server.sent.at(-1)).toEqual({ event: 'player:join', payload: { pin: '123456', name: 'Ana' } });
  });

  it('asks for another nickname when it is taken', async () => {
    const server = new FakeServer();
    server.replies.set('player:join', { ok: false, code: 'name-taken', message: 'That nickname is taken. Pick another one.' });
    renderPage(server);

    await joinAs('Ana');

    expect(await screen.findByRole('alert')).toHaveTextContent('nickname is taken');
    expect(screen.getByLabelText('Nickname')).toHaveValue('Ana'); // what they typed is still there to edit
  });

  it('answers a question, then waits', async () => {
    const server = new FakeServer();
    server.replies.set('player:join', { ok: true, playerToken: 't', view: base });
    server.replies.set('player:answer', { ok: true });
    renderPage(server);
    await joinAs('Ana');
    await screen.findByRole('heading', { name: "You're in!" });

    server.fire('state', { ...base, phase: 'question', question, remainingMs: 20_000 });
    await userEvent.click(screen.getByRole('button', { name: /Mars/ }));
    expect(server.sent.at(-1)).toEqual({ event: 'player:answer', payload: { choice: 1 } });
    server.fire('state', { ...base, phase: 'question', question, remainingMs: 15_000, answered: true });

    expect(screen.getByRole('status')).toHaveTextContent('Answer sent');
    screen.getAllByRole('button').forEach((b) => expect(b).toBeDisabled());
  });

  it('shows the result and the place after the question closes', async () => {
    const server = new FakeServer();
    server.replies.set('player:join', { ok: true, playerToken: 't', view: base });
    renderPage(server);
    await joinAs('Ana');
    await screen.findByRole('heading', { name: "You're in!" });

    server.fire('state', {
      ...base,
      phase: 'reveal',
      question,
      score: 950,
      rank: 1,
      reveal: { correct: 1, counts: [0, 1, 0, 0], noAnswer: 0, yourChoice: 1, outcome: { correct: true, base: 950, bonus: 0, points: 950, streak: 1 } },
    });

    expect(screen.getByRole('heading', { name: 'Correct!' })).toBeInTheDocument();
    expect(screen.getByText('The answer was Mars.')).toBeInTheDocument();
    expect(screen.getByText('1st of 3')).toBeInTheDocument();
    expect(screen.getByText('950 pts')).toBeInTheDocument();
  });

  it('refreshing mid-question puts the player straight back in, with their answer state kept', async () => {
    const server = new FakeServer();
    server.replies.set('player:rejoin', { ok: true, view: { ...base, phase: 'question', question, remainingMs: 9_000, answered: true } });

    renderPage(server, { pin: '123456', playerToken: 'secret' });

    expect(await screen.findByRole('status')).toHaveTextContent('Answer sent');
    expect(screen.queryByLabelText('Game code')).not.toBeInTheDocument();
    expect(server.sent).toEqual([{ event: 'player:rejoin', payload: { pin: '123456', playerToken: 'secret' } }]);
  });

  it('shows the join form with an explanation when the saved game is gone', async () => {
    const server = new FakeServer();
    server.replies.set('player:rejoin', { ok: false, code: 'unauthorized' });

    renderPage(server, { pin: '123456', playerToken: 'old' });

    expect(await screen.findByRole('alert')).toHaveTextContent(/no longer in that game/);
    expect(screen.getByLabelText('Game code')).toBeInTheDocument();
  });

  it('sends a removed player back to the join form and says why', async () => {
    const server = new FakeServer();
    server.replies.set('player:join', { ok: true, playerToken: 't', view: base });
    renderPage(server);
    await joinAs('Ana');
    await screen.findByRole('heading', { name: "You're in!" });

    server.fire('kicked');

    expect(await screen.findByRole('alert')).toHaveTextContent('The host removed you from the game.');
    expect(screen.getByLabelText('Game code')).toBeInTheDocument();
  });

  it('shows a reconnecting notice when the connection drops, and removes it when it returns', () => {
    const { server } = renderPage();

    server.fire('disconnect');
    expect(screen.getByRole('status')).toHaveTextContent(/reconnecting/i);
    server.fire('connect');

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the final place with the player marked, and lets them join another game', async () => {
    const server = new FakeServer();
    server.replies.set('player:join', { ok: true, playerToken: 't', view: base });
    const { storage } = renderPage(server);
    await joinAs('Ana');
    await screen.findByRole('heading', { name: "You're in!" });

    server.fire('state', {
      ...base,
      phase: 'ended',
      score: 1975,
      rank: 2,
      leaderboard: [
        { id: 'p2', rank: 1, name: 'Ben', score: 2000, change: null, connected: true },
        { id: 'p1', rank: 2, name: 'Ana', score: 1975, change: null, connected: true },
      ],
    });

    expect(screen.getByText('You finished #2 with 1975 points.')).toBeInTheDocument();
    expect(screen.getByText('Ana', { selector: 'span span, span' }).closest('li')).toHaveAttribute('aria-current', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Join another game' }));

    expect(await screen.findByLabelText('Game code')).toBeInTheDocument();
    expect(storage.has(PLAYER_SESSION_KEY)).toBe(false);
  });
});
