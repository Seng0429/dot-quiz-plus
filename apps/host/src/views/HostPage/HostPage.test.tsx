import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { validQuizInput } from '@dotquiz/contract/testing';
import type { SessionResult } from '@dotquiz/contract';
import type { HostView } from '@/shared/protocol';
import { makeStore } from '@/store/store';
import type { ClientSocket } from '@/store/socketMiddleware';
import { HostPage } from './HostPage';

const downloadJson = jest.fn();
jest.mock('@/lib/downloadJson', () => ({ ...jest.requireActual('@/lib/downloadJson'), downloadJson: (...args: unknown[]) => downloadJson(...args) }));

const baseView: HostView = {
  role: 'host',
  pin: '123456',
  phase: 'lobby',
  locked: false,
  quizTitle: 'Space basics',
  question: null,
  remainingMs: null,
  answeredCount: 0,
  players: [],
  reveal: null,
  leaderboard: [],
};
const question = { number: 1, total: 2, text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], timeSeconds: 20 };
const board = [{ id: 'a', rank: 1, name: 'Ana', score: 950, change: null, connected: true }];
const result: SessionResult = {
  format: 'dotquiz.session-result',
  version: 1,
  game: { id: 'g', quizTitle: 'Space basics', startedAt: '2026-12-01T09:00:00.000Z', endedAt: '2026-12-01T09:05:00.000Z', playerCount: 1 },
  questions: [],
  leaderboard: [{ rank: 1, name: 'Ana', score: 950, correctAnswers: 1, bestStreak: 1 }],
};

/** A pretend server: records what the page sends, answers as we decide, and can push state. */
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
  push(view: HostView) {
    act(() => this.listeners.get('state')?.(view));
  }
  connect() {
    act(() => this.listeners.get('connect')?.());
  }
}

function renderPage(server = new FakeServer(), saved?: string) {
  const storage = new Map<string, string>(saved ? [['dotquiz.host.session', saved]] : []);
  const store = makeStore({
    createSocket: () => server,
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v), removeItem: (k) => void storage.delete(k) },
  });
  render(
    <Provider store={store}>
      <HostPage />
    </Provider>,
  );
  server.connect();
  return { server, store, storage };
}

const quizFile = (content: unknown) => new File([JSON.stringify(content)], 'quiz.json', { type: 'application/json' });

describe('HostPage', () => {
  beforeEach(() => downloadJson.mockClear());

  it('starts on the import screen and does not contact the server for a broken file', async () => {
    const { server } = renderPage();

    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), quizFile({ ...validQuizInput(), questions: [] }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot be used yet/);
    expect(server.sent.find((s) => s.event === 'host:create')).toBeUndefined();
  });

  it('shows the problems the server reports for a file the browser accepted', async () => {
    const server = new FakeServer();
    server.replies.set('host:create', { ok: false, message: 'This quiz file has problems.', problems: [{ path: 'title', message: 'The server does not like the title.' }] });
    renderPage(server);

    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), quizFile(validQuizInput()));

    expect(await screen.findByText('The server does not like the title.')).toBeInTheDocument();
    expect(screen.queryByText('Game code')).not.toBeInTheDocument();
  });

  it('imports a valid quiz and shows the lobby with the code and the players as they join', async () => {
    const server = new FakeServer();
    server.replies.set('host:create', { ok: true, pin: '123456', hostToken: 'secret', view: baseView });
    renderPage(server);

    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), quizFile(validQuizInput()));

    expect(await screen.findByLabelText('Game code 1 2 3 4 5 6')).toBeInTheDocument();
    expect(screen.getByText('Waiting for players…')).toBeInTheDocument();
    server.push({ ...baseView, players: [{ id: 'a', name: 'Ana', connected: true, answered: false }] });
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start game' })).toBeEnabled();
  });

  it('plays through question, reveal, leaderboard and the final screen, then downloads the results', async () => {
    const server = new FakeServer();
    server.replies.set('host:create', { ok: true, pin: '123456', hostToken: 'secret', view: baseView });
    server.replies.set('host:next', { ok: true });
    server.replies.set('host:result', { ok: true, result });
    renderPage(server);
    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), quizFile(validQuizInput()));
    await screen.findByLabelText(/game code/i);

    server.push({ ...baseView, phase: 'question', question, remainingMs: 20_000, answeredCount: 0, players: [{ id: 'a', name: 'Ana', connected: true, answered: false }] });
    expect(screen.getByRole('heading', { name: question.text })).toBeInTheDocument();

    server.push({ ...baseView, phase: 'reveal', question, reveal: { correct: 1, counts: [0, 1, 0, 0], noAnswer: 0 }, leaderboard: board, players: [] });
    expect(screen.getByText('Mars').closest('li')).toHaveTextContent('Correct');

    server.push({ ...baseView, phase: 'scoreboard', question, leaderboard: board });
    const standings = screen.getByRole('region', { name: 'Leaderboard' });
    expect(within(standings).getByText('Ana')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next question' }));
    expect(server.sent.at(-1)?.event).toBe('host:next');

    server.push({ ...baseView, phase: 'ended', leaderboard: board });
    expect(await screen.findByRole('heading', { name: 'Game over: Space basics' })).toBeInTheDocument();
    const download = await screen.findByRole('button', { name: 'Download results' });
    await waitFor(() => expect(download).toBeEnabled());
    await userEvent.click(download);

    expect(downloadJson).toHaveBeenCalledWith('dotquiz-results-space-basics-2026-12-01.json', result);
  });

  it('resumes the game after a refresh using the saved secret, without asking for the file again', async () => {
    const server = new FakeServer();
    server.replies.set('host:resume', { ok: true, view: { ...baseView, players: [{ id: 'a', name: 'Ana', connected: true, answered: false }] } });

    renderPage(server, JSON.stringify({ pin: '123456', hostToken: 'secret' }));

    expect(await screen.findByLabelText('Game code 1 2 3 4 5 6')).toBeInTheDocument();
    expect(screen.queryByLabelText(/choose a quiz file/i)).not.toBeInTheDocument();
  });

  it('shows the server message when the host presses start too early', async () => {
    const server = new FakeServer();
    server.replies.set('host:create', { ok: true, pin: '123456', hostToken: 'secret', view: { ...baseView, players: [{ id: 'a', name: 'Ana', connected: true, answered: false }] } });
    server.replies.set('host:next', { ok: false, message: 'Wait for at least one player to join.' });
    renderPage(server);
    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), quizFile(validQuizInput()));

    await userEvent.click(await screen.findByRole('button', { name: 'Start game' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Wait for at least one player to join.');
  });

  it('says when the connection is lost', () => {
    const { server } = renderPage();

    act(() => server.listeners.get('disconnect')?.());

    expect(screen.getByRole('status')).toHaveTextContent(/connection lost/i);
  });

  it('starts a new game from the final screen', async () => {
    const server = new FakeServer();
    server.replies.set('host:create', { ok: true, pin: '123456', hostToken: 'secret', view: baseView });
    server.replies.set('host:result', { ok: true, result });
    const { storage } = renderPage(server);
    await userEvent.upload(screen.getByLabelText(/choose a quiz file/i), quizFile(validQuizInput()));
    await screen.findByLabelText(/game code/i);
    server.push({ ...baseView, phase: 'ended', leaderboard: board });

    await userEvent.click(await screen.findByRole('button', { name: 'Start a new game' }));

    expect(await screen.findByLabelText(/choose a quiz file/i)).toBeInTheDocument();
    expect(storage.has('dotquiz.host.session')).toBe(false);
  });
});
