/**
 * Failure-isolation demo. Proves the two apps are independent:
 *   1. with the HOST stopped, the creator still serves its page,
 *   2. with the CREATOR stopped, the host still runs a whole game over Socket.IO.
 *
 * Needs a production build first:   npm run build
 * Run:                              node scripts/failure-isolation.mjs
 * Uses ports 3300 (creator) and 3301 (host) so it never clashes with `npm run dev`.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../apps/host/package.json', import.meta.url));
const { io } = require('socket.io-client');

const CREATOR = 3300;
const HOST = 3301;
const children = [];

const waitFor = async (url, label) => {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${label} did not start`);
};
const isUp = async (url) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
};
const check = (label, ok) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) process.exitCode = 1;
};

const quiz = {
  format: 'dotquiz.quiz',
  version: 1,
  title: 'Isolation',
  description: '',
  questions: [{ text: 'Is the host independent?', options: ['Yes', 'No'], correct: 0, time: 10 }],
};

async function playOneGame() {
  const socket = io(`http://localhost:${HOST}`, { transports: ['websocket'] });
  await new Promise((resolve) => socket.on('connect', resolve));
  const created = await socket.timeout(3000).emitWithAck('host:create', { quiz });
  socket.close();
  return created.ok === true && /^\d{6}$/.test(created.pin);
}

const run = async () => {
  const startIn = (cwd, command, args, env) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'ignore', detached: true });
    children.push(child);
    return () => {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {}
    };
  };
  const stopCreator = startIn(new URL('../apps/creator/', import.meta.url).pathname, 'npx', ['next', 'start', '-p', String(CREATOR)], {});
  const stopHost = startIn(new URL('../apps/host/', import.meta.url).pathname, 'npx', ['tsx', 'server.ts'], {
    NODE_ENV: 'production',
    HOST_PORT: String(HOST),
  });
  await waitFor(`http://localhost:${CREATOR}/`, 'creator');
  await waitFor(`http://localhost:${HOST}/`, 'host');
  check('both apps are up', true);

  console.log('\n-- Stop the HOST --');
  stopHost();
  await new Promise((r) => setTimeout(r, 1500));
  check('host is down', !(await isUp(`http://localhost:${HOST}/`)));
  check('creator still serves its page', await isUp(`http://localhost:${CREATOR}/`));

  console.log('\n-- Start the HOST again, stop the CREATOR --');
  const stopHost2 = startIn(new URL('../apps/host/', import.meta.url).pathname, 'npx', ['tsx', 'server.ts'], {
    NODE_ENV: 'production',
    HOST_PORT: String(HOST),
  });
  await waitFor(`http://localhost:${HOST}/`, 'host (restart)');
  stopCreator();
  await new Promise((r) => setTimeout(r, 1500));
  check('creator is down', !(await isUp(`http://localhost:${CREATOR}/`)));
  check('host still creates a game with a quiz file', await playOneGame());
  stopHost2();
};

run()
  .catch((error) => {
    console.error('FAIL ', error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const child of children) {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {}
    }
    setTimeout(() => process.exit(), 500);
  });
