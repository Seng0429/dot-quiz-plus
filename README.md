# dotQuiz

A quiz creator and a live quiz game host, built as two independent Next.js apps in one monorepo.

| App | Port | What it does |
|---|---|---|
| `apps/creator` | 3000 | Build a quiz and export it as `quiz.json` |
| `apps/host` | 3001 | Import `quiz.json`, run a live game (Socket.IO), export `results.json` |

Shared code lives in `packages/`: `contract` (quiz and results formats), `game-engine` (pure game rules), `ui` (atoms and SCSS tokens).
The two apps never import each other; they only exchange files.

## Run it

Needs Node 22+.

```bash
npm install
npm run dev        # both apps; creator http://localhost:3000, host http://localhost:3001
npm test           # every workspace
npm run typecheck
npm run lint       # includes the architecture rules (import direction)
npm run build && npm start   # production mode
```

Phones on the same Wi-Fi can open the host at `http://<your-computer-ip>:3001`.

### Games that survive a restart (Redis)

By default games live in memory and end if the host server restarts. To keep them:

```bash
docker compose up -d redis
GAME_STORE=redis npm run dev:host
```

`npm test` includes tests against a real Redis (`docker compose up -d redis` first, or `SKIP_REDIS_TESTS=1 npm test` to skip them).
How it works and every command used: [docs/REDIS_NOTES.md](docs/REDIS_NOTES.md).

## Status

| Phase | Status |
|---|---|
| 0 Setup | done |
| 1 Contract and engine | done |
| 2 Host server (in-memory) | done |
| 3 Host UI | done |
| 4 Player UI and rejoin | done |
| 5 Redis | done |
| 6 Creator | done |
| 7 Hardening | done |
| 8 Docs and open source | done |

A ready-made 30-question quiz for trying the host is in [`samples/quiz-30-questions.json`](samples/quiz-30-questions.json).

Security and limits: [docs/HARDENING.md](docs/HARDENING.md). Prove the apps are independent with `npm run demo:isolation` (after `npm run build`).

Plan: [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md). Details (identity, rejoin, Redis keys, results format): [docs/ROADMAP_DETAILS.md](docs/ROADMAP_DETAILS.md).
Folder rules: [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md).

## Conventions

- TypeScript strict everywhere; Redux Toolkit for state; Jest + React Testing Library.
- CSS Modules written in SCSS. No Tailwind. Shared tokens and mixins in `packages/ui/src/styles` (`@use 'tokens'`, `@use 'mixins'`, `@use 'breakpoints'`).
- Atomic design: `views -> templates -> organisms -> molecules -> atoms`, imports go down only (lint enforces it).
- One folder per component: `Component.tsx`, `Component.module.scss`, `Component.test.tsx`, `index.ts`.
- Each app's server code is layered: `api -> services -> domain/repositories`. Config is read in one validated place.

## Contributing and license

Issues and pull requests are welcome. Before a PR: `npm run lint && npm run typecheck && npm test`.
Security problems: see [SECURITY.md](SECURITY.md). Licensed under the [MIT License](LICENSE).

## Not affiliated with Kahoot

dotQuiz is an independent open-source project made for learning and classroom use.
It is not affiliated with, endorsed by, or sponsored by Kahoot! AS. "Kahoot" is a trademark of its owner;
it is mentioned only to describe the kind of game. dotQuiz uses its own name, code and design.
