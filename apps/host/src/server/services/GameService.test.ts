/**
 * @jest-environment node
 */
import { validateSessionResult } from '@dotquiz/contract';
import { MemoryGameRepository } from '../repositories/memory/MemoryGameRepository';
import { GameService, type HostSession, type PlayerSession } from './GameService';

const quiz = () => ({
  format: 'dotquiz.quiz',
  version: 1,
  title: 'Space basics',
  description: '',
  questions: [
    { text: 'Which planet is the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, time: 20 },
    { text: 'How many moons does Earth have?', options: ['0', '1', '2'], correct: 1, time: 20 },
  ],
});

function setup() {
  let time = 1_000_000;
  let counter = 0;
  const service = new GameService({
    repo: new MemoryGameRepository(),
    now: () => time,
    randomInt: (max) => (counter += 7919) % max,
    newId: () => `id-${(counter += 1)}`,
  });
  return { service, advance: (ms: number) => (time += ms) };
}

async function lobbyWith(names: string[]) {
  const ctx = setup();
  const created = await ctx.service.createGame(quiz());
  if (!created.ok) throw new Error('quiz should be valid');
  const players: { session: PlayerSession; token: string }[] = [];
  for (const name of names) {
    const joined = await ctx.service.joinGame(created.pin, name);
    if (!joined.ok) throw new Error(`join failed: ${joined.message}`);
    players.push({ session: joined.session, token: joined.playerToken });
  }
  return { ...ctx, created, host: created.session as HostSession, players };
}

/** lobby -> intro -> question */
async function openQuestion(ctx: Awaited<ReturnType<typeof lobbyWith>>) {
  await ctx.service.next(ctx.host);
  ctx.advance(8000);
  await ctx.service.tick(ctx.host.gameId);
}

describe('createGame', () => {
  it('rejects an invalid quiz and lists every problem', async () => {
    const { service } = setup();
    const bad = quiz();
    bad.questions[0]!.correct = 9;
    bad.title = '';

    const result = await service.createGame(bad);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.length).toBeGreaterThanOrEqual(2);
  });

  it('creates a lobby with a 6-digit PIN and a secret host token', async () => {
    const { created } = await lobbyWith([]);

    expect(created.pin).toMatch(/^\d{6}$/);
    expect(created.hostToken.length).toBeGreaterThan(30);
    expect(created.view).toMatchObject({ phase: 'lobby', locked: false, players: [] });
  });

  it('never puts the quiz or the answer key in what the host or a player is sent before the reveal', async () => {
    const ctx = await lobbyWith(['Ana']);
    await openQuestion(ctx);

    const hostView = JSON.stringify(await ctx.service.hostView(ctx.host));
    const playerView = JSON.stringify(await ctx.service.playerView(ctx.players[0]!.session));

    for (const view of [hostView, playerView]) {
      expect(view).not.toContain('"correct"');
      expect(view).not.toContain('"reveal":{');
    }
    expect(playerView).toContain('Mars'); // options are shown, but not which one is right
    expect(playerView).not.toContain('How many moons'); // later questions stay hidden
  });
});

describe('time left in a view', () => {
  it('is how many milliseconds remain, so phones with a wrong clock still count down correctly', async () => {
    const ctx = await lobbyWith(['Ana']);
    expect((await ctx.service.hostView(ctx.host))!.remainingMs).toBeNull(); // lobby has no timer
    await openQuestion(ctx);

    expect((await ctx.service.hostView(ctx.host))!.remainingMs).toBe(20_000);
    ctx.advance(5000);
    expect((await ctx.service.playerView(ctx.players[0]!.session))!.remainingMs).toBe(15_000);
    ctx.advance(60_000);
    expect((await ctx.service.hostView(ctx.host))!.remainingMs).toBe(0);
  });

  it('tells a player their own id', async () => {
    const ctx = await lobbyWith(['Ana']);

    expect((await ctx.service.playerView(ctx.players[0]!.session))!.id).toBe(ctx.players[0]!.session.playerId);
  });
});

describe('joining', () => {
  it('lets players join with the PIN and gives each their own token', async () => {
    const { players } = await lobbyWith(['Ana', 'Ben']);

    expect(players[0]!.token).not.toBe(players[1]!.token);
  });

  it('refuses a duplicate nickname (ignoring case), an empty one, and an unknown PIN', async () => {
    const { service, created } = await lobbyWith(['Ana']);

    expect(await service.joinGame(created.pin, 'ana')).toMatchObject({ ok: false, code: 'name-taken' });
    expect(await service.joinGame(created.pin, '   ')).toMatchObject({ ok: false, code: 'bad-name' });
    expect(await service.joinGame(created.pin, 'x'.repeat(21))).toMatchObject({ ok: false, code: 'bad-name' });
    expect(await service.joinGame('000000', 'Zed')).toMatchObject({ ok: false, code: 'not-found' });
    expect(await service.joinGame(12345, 'Zed')).toMatchObject({ ok: false, code: 'not-found' });
  });

  it('refuses new players while the lobby is locked, and accepts them again after unlocking', async () => {
    const { service, created, host } = await lobbyWith(['Ana']);

    await service.setLocked(host, true);
    expect(await service.joinGame(created.pin, 'Ben')).toMatchObject({ ok: false, code: 'locked' });
    await service.setLocked(host, false);
    expect(await service.joinGame(created.pin, 'Ben')).toMatchObject({ ok: true });
  });
});

describe('who is who (roles come from secrets, not from pages)', () => {
  it('only the real host token resumes the host session', async () => {
    const { service, created, players } = await lobbyWith(['Ana']);

    expect(await service.resumeHost(created.pin, created.hostToken)).toMatchObject({ ok: true });
    expect(await service.resumeHost(created.pin, 'wrong')).toMatchObject({ ok: false, code: 'unauthorized' });
    expect(await service.resumeHost(created.pin, players[0]!.token)).toMatchObject({ ok: false }); // a player token is not a host token
    expect(await service.resumeHost(created.pin, undefined)).toMatchObject({ ok: false });
  });

  it('a host token does not work as a player token, and a wrong token does not rejoin', async () => {
    const { service, created } = await lobbyWith(['Ana']);

    expect(await service.rejoinPlayer(created.pin, created.hostToken)).toMatchObject({ ok: false });
    expect(await service.rejoinPlayer(created.pin, 'nope')).toMatchObject({ ok: false });
    expect(await service.rejoinPlayer('000000', created.hostToken)).toMatchObject({ ok: false });
  });

  it('stores only hashes of tokens', async () => {
    const repo = new MemoryGameRepository();
    const service = new GameService({ repo, now: () => 1, randomInt: () => 5, newId: () => 'g1' });
    const created = await service.createGame(quiz());
    if (!created.ok) throw new Error('invalid');

    const stored = JSON.stringify(await repo.findById('g1'));

    expect(stored).not.toContain(created.hostToken);
  });
});

describe('rejoin', () => {
  it('brings a player back with the same name, score and state', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben']);
    await openQuestion(ctx);
    await ctx.service.answer(ctx.players[0]!.session, 1);
    await ctx.service.setConnected(ctx.host.gameId, ctx.players[0]!.session.playerId, false);

    const back = await ctx.service.rejoinPlayer(ctx.created.pin, ctx.players[0]!.token);

    expect(back).toMatchObject({ ok: true, view: { name: 'Ana', phase: 'question', answered: true } });
  });

  it('a kicked player can no longer rejoin', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben']);
    await ctx.service.kick(ctx.host, ctx.players[0]!.session.playerId);

    expect(await ctx.service.rejoinPlayer(ctx.created.pin, ctx.players[0]!.token)).toMatchObject({ ok: false });
  });
});

describe('running a game', () => {
  it('cannot start without players', async () => {
    const { service, created } = await lobbyWith([]);

    expect(await service.next(created.session)).toMatchObject({ ok: false, message: 'Wait for at least one player to join.' });
  });

  it('plays through intro, question, reveal, scoreboard and ends after the last reveal', async () => {
    const ctx = await lobbyWith(['Ana']);
    const phases = async () => (await ctx.service.hostView(ctx.host))!.phase;
    const seen = [await phases()];

    await ctx.service.next(ctx.host);
    seen.push(await phases());
    ctx.advance(8000);
    await ctx.service.tick(ctx.host.gameId);
    seen.push(await phases());
    await ctx.service.answer(ctx.players[0]!.session, 1); // the only player answers -> question closes early
    seen.push(await phases());
    await ctx.service.next(ctx.host);
    seen.push(await phases());
    await ctx.service.next(ctx.host); // scoreboard -> intro of question 2
    seen.push(await phases());
    ctx.advance(8000);
    await ctx.service.tick(ctx.host.gameId);
    seen.push(await phases());
    ctx.advance(20_000); // nobody answers, time runs out
    await ctx.service.tick(ctx.host.gameId);
    seen.push(await phases());
    await ctx.service.next(ctx.host);
    seen.push(await phases());

    expect(seen).toEqual(['lobby', 'intro', 'question', 'reveal', 'scoreboard', 'intro', 'question', 'reveal', 'ended']);
  });

  it('does not move on early from a tick, and a repeated tick does nothing extra', async () => {
    const ctx = await lobbyWith(['Ana']);
    await ctx.service.next(ctx.host);

    expect(await ctx.service.tick(ctx.host.gameId)).toBe(false); // intro not over yet
    ctx.advance(8000);
    expect(await ctx.service.tick(ctx.host.gameId)).toBe(true);
    expect(await ctx.service.tick(ctx.host.gameId)).toBe(false); // question just started, not over
  });

  it('scores by speed and shows the answer key only after the reveal', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben']);
    await openQuestion(ctx);
    ctx.advance(5000);
    await ctx.service.answer(ctx.players[0]!.session, 1); // right, 5 s of 20 s -> 875
    await ctx.service.answer(ctx.players[1]!.session, 0); // wrong

    const ana = await ctx.service.playerView(ctx.players[0]!.session);
    const ben = await ctx.service.playerView(ctx.players[1]!.session);

    expect(ana).toMatchObject({ phase: 'reveal', score: 875, rank: 1, reveal: { correct: 1, yourChoice: 1, outcome: { points: 875 } } });
    expect(ben).toMatchObject({ score: 0, rank: 2, reveal: { yourChoice: 0, outcome: { points: 0 } } });
  });

  it('counts how many chose each option and who stayed silent, for the host', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben', 'Cho']);
    await openQuestion(ctx);
    await ctx.service.answer(ctx.players[0]!.session, 1);
    await ctx.service.answer(ctx.players[1]!.session, 1);
    ctx.advance(20_000);
    await ctx.service.tick(ctx.host.gameId);

    const view = await ctx.service.hostView(ctx.host);

    expect(view!.reveal).toEqual({ correct: 1, counts: [0, 2, 0, 0], noAnswer: 1 });
    expect(view!.leaderboard.map((row) => row.name)).toEqual(['Ana', 'Ben', 'Cho']);
  });

  it('rejects answers that are late, repeated, out of range, or from nobody', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben']);
    const [ana] = ctx.players;
    expect(await ctx.service.answer(ana!.session, 1)).toMatchObject({ ok: false, code: 'not-open' });

    await openQuestion(ctx);

    expect(await ctx.service.answer(ana!.session, 9)).toMatchObject({ code: 'bad-choice' });
    expect(await ctx.service.answer(ana!.session, '1')).toMatchObject({ code: 'bad-choice' });
    expect(await ctx.service.answer(ana!.session, 1.5)).toMatchObject({ code: 'bad-choice' });
    expect(await ctx.service.answer(ana!.session, 1)).toMatchObject({ ok: true });
    expect(await ctx.service.answer(ana!.session, 2)).toMatchObject({ code: 'already-answered' });
    ctx.advance(20_001);
    expect(await ctx.service.answer(ctx.players[1]!.session, 1)).toMatchObject({ code: 'too-late' });
    expect(await ctx.service.answer({ role: 'player', gameId: ctx.host.gameId, playerId: 'ghost' }, 1)).toMatchObject({ code: 'unauthorized' });
  });

  it('does not wait for a player who is offline', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben']);
    await openQuestion(ctx);
    await ctx.service.setConnected(ctx.host.gameId, ctx.players[1]!.session.playerId, false);

    await ctx.service.answer(ctx.players[0]!.session, 1);

    expect((await ctx.service.hostView(ctx.host))!.phase).toBe('reveal');
  });

  it('ends the question when the last player who has not answered is kicked', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben']);
    await openQuestion(ctx);
    await ctx.service.answer(ctx.players[0]!.session, 1);

    await ctx.service.kick(ctx.host, ctx.players[1]!.session.playerId);

    expect((await ctx.service.hostView(ctx.host))!.phase).toBe('reveal');
  });

  it('gives a streak bonus on consecutive right answers', async () => {
    const ctx = await lobbyWith(['Ana']);
    await openQuestion(ctx);
    await ctx.service.answer(ctx.players[0]!.session, 1); // instant: 1000
    await ctx.service.next(ctx.host);
    await ctx.service.next(ctx.host);
    ctx.advance(8000);
    await ctx.service.tick(ctx.host.gameId);
    await ctx.service.answer(ctx.players[0]!.session, 1); // instant: 1000 + 100

    expect((await ctx.service.playerView(ctx.players[0]!.session))!.score).toBe(2100);
  });
});

describe('the results file', () => {
  it('is not available before the game ends', async () => {
    const ctx = await lobbyWith(['Ana']);

    expect(await ctx.service.getResult(ctx.host)).toMatchObject({ ok: false, code: 'not-finished' });
  });

  it('after a full game passes the contract validator, with option counts and the leaderboard', async () => {
    const ctx = await lobbyWith(['Ana', 'Ben']);
    await openQuestion(ctx);
    ctx.advance(2000);
    await ctx.service.answer(ctx.players[0]!.session, 1);
    await ctx.service.answer(ctx.players[1]!.session, 2);
    await ctx.service.next(ctx.host); // scoreboard
    await ctx.service.next(ctx.host); // intro 2
    ctx.advance(8000);
    await ctx.service.tick(ctx.host.gameId);
    await ctx.service.answer(ctx.players[0]!.session, 1);
    await ctx.service.answer(ctx.players[1]!.session, 1);
    await ctx.service.next(ctx.host); // end

    const exported = await ctx.service.getResult(ctx.host);

    expect(exported.ok).toBe(true);
    if (!exported.ok) return;
    expect(validateSessionResult(exported.result).ok).toBe(true);
    expect(exported.result.questions.map((q) => q.options.map((o) => o.count))).toEqual([
      [0, 1, 1, 0],
      [0, 2, 0],
    ]);
    expect(exported.result.leaderboard.map((e) => [e.rank, e.name])).toEqual([
      [1, 'Ana'],
      [2, 'Ben'],
    ]);
    expect(exported.result.game.id).toBe(ctx.host.gameId);
    expect(JSON.stringify(exported.result)).not.toContain(ctx.created.pin);
  });

  it('when ended early, contains only the finished questions and still validates', async () => {
    const ctx = await lobbyWith(['Ana']);
    await openQuestion(ctx);
    await ctx.service.answer(ctx.players[0]!.session, 1);
    await ctx.service.end(ctx.host);

    const exported = await ctx.service.getResult(ctx.host);

    expect(exported.ok && exported.result.questions).toHaveLength(1);
    expect(exported.ok && validateSessionResult(exported.result).ok).toBe(true);
    expect(await ctx.service.end(ctx.host)).toMatchObject({ ok: false, code: 'already-ended' });
  });

  it('does not let anyone join a finished game', async () => {
    const ctx = await lobbyWith(['Ana']);
    await ctx.service.end(ctx.host);

    expect(await ctx.service.joinGame(ctx.created.pin, 'Late')).toMatchObject({ ok: false, code: 'ended' });
  });
});
