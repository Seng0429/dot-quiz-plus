# dotQuiz build plan (final decisions, v2 of the roadmap)

This replaces the open questions in `ROADMAP_DETAILS.md`. Sections 5 to 8 of that file (host vs joiner identity, rejoin, Redis
keys, results format) still apply unchanged.

## 1. Final decisions

| # | Decision | One-line reason |
|---|---|---|
| 1 | **Monorepo** (npm workspaces), working name `dotquiz/`, built as a new folder; v2 stays untouched | shared contract and engine now, more apps later |
| 2 | **Two separate Next.js apps (App Router, TypeScript):** `apps/creator` and `apps/host` | different needs; one can be down while the other works |
| 3 | **Shared packages:** `contract`, `game-engine`, `ui` | one format, one set of rules, one design system |
| 4 | **Each app has its own BFF layer** (route handlers call `services/`, `domain/`, `repositories/`) | a real backend can replace implementations later without touching the UI |
| 5 | **No database.** Users keep their own quiz JSON. | minimal hosting, open-source friendly |
| 6 | **Redis only for live game state** in `apps/host`, behind a `GameRepository` interface; in-memory version first | you learn Redis on top of tested rules |
| 7 | **Integration by contract:** quiz.json (creator → host), results.json (host → future reports). Hand-off by file now. | no runtime dependency between apps |
| 8 | **Styling:** CSS Modules in SCSS, no Tailwind. **State:** Redux Toolkit. **Tests:** Jest + React Testing Library. **Atomic design** components. | your habits |
| 9 | **Structure rules** from `PROJECT_STRUCTURE_TEMPLATE.md` (Variant C monorepo, Variant B front end, Variant A server layers inside each app) | one convention |
| 10 | **Host token** kept per browser tab; lobby lock available; late joiners allowed by default | safest simple default |

**Not now (documented as future):** the portal, materials management, report generation, login, a separate backend, the
Module Federation shell, a third display screen, microservices, the AI generator (it can be reused from v2 inside the
creator later).

## 2. Repository layout

```
dotquiz/
├── apps/
│   ├── creator/                      Next.js: build quizzes, export quiz.json
│   │   └── src/
│   │       ├── app/                  App Router routes (thin)
│   │       ├── pages/                (views: QuizListPage, QuizEditorPage)  [see note]
│   │       ├── components/ atoms/ molecules/ organisms/ templates/
│   │       ├── store/  services/  hooks/  styles/  config/
│   │       └── server/               BFF: services/ domain/ repositories/ integrations/
│   └── host/                         Next.js + custom server (Socket.IO)
│       ├── server.ts                 custom server entry, wires sockets and Next
│       └── src/
│           ├── app/                  routes: /host/..., /play/...
│           ├── components/ store/ services/ hooks/ styles/ config/
│           └── server/
│               ├── api/events/       host.events.ts, player.events.ts
│               ├── api/middlewares/  auth, rateLimit
│               ├── services/         host.service, player.service, results.service
│               ├── repositories/     game.repository.ts, memory/, redis/
│               └── config/           env.schema.ts
├── packages/
│   ├── contract/                     quiz schema + validator, results schema, types (versioned)
│   ├── game-engine/                  pure rules: scoring, phases, leaderboard, option counts
│   └── ui/                           atoms and SCSS tokens used by both apps
├── docs/
├── package.json                      workspaces: apps/*, packages/*
├── tsconfig.base.json
└── README.md  LICENSE  .gitignore  .env.example
```

Note on `pages/`: in Next.js App Router, `app/` holds the route files. To keep your "views" idea, each route file only
renders a view component from `views/` (rename `pages/` to `views/` to avoid any confusion with the old Next.js Pages Router).

Rules: apps never import each other; they import only `packages/*`. `game-engine` and `contract` import nothing from the apps.
Component imports go down only: views → templates → organisms → molecules → atoms.

## 3. Phases (each ends with tests passing)

| Phase | What | Done when |
|---|---|---|
| **0 Setup** | monorepo, two Next.js apps, TypeScript strict, Jest + RTL, SCSS modules, lint rules for import direction, custom server skeleton in host | `npm run dev` starts both apps; `npm test` runs a sample test in each workspace |
| **1 Contract and engine** | `contract`: quiz validator (all problems at once), results schema, `version` field. `game-engine`: phases, scoring, streaks, leaderboard order and ties, option counts | unit tests for every rule and every validation error |
| **2 Host server (in-memory)** | `GameRepository` + memory version; host:create with JSON, tokens (hashed), start/next/kick/lock/end, player join/answer/rejoin, results export | Jest tests incl. a full simulated game and "a player cannot call host events" |
| **3 Host UI** | import page with error list, lobby (PIN + QR), question, per-question leaderboard, final, Download results | RTL tests for import errors, lobby, leaderboard, download |
| **4 Player UI and rejoin** | join, answer, result, auto reconnect, resume as host | tests for refresh mid-question, duplicate nickname, kicked player |
| **5 Redis** | `RedisGameRepository`, atomic question closing, TTLs, restart recovery; same contract tests run on both repositories | killing and restarting the server mid-game resumes it |
| **6 Creator** | editor, local draft, import/export quiz.json that the host accepts | RTL tests; exported file passes the host validator |
| **7 Hardening** | rate limits, lobby lock, size caps, no payload logging, failure-isolation demo | test proves a player cannot read the quiz or answer key early |
| **8 Docs and open source** | README, LICENSE, SECURITY.md, diagrams, trade-offs, interview Q&A | a newcomer hosts a game within five minutes |

**Minimum useful release = Phases 0 to 4.** That already gives you a working host for internal use.

## 4. How the apps connect

```
creator ──quiz.json (file)──► host ──results.json (file)──► (future reports)
```
Future hand-offs (postMessage, link with quiz ID) are added later behind the same contracts; the redirect rules
(allowlist, nothing secret in URLs) are in `ROADMAP_DETAILS.md` and the chat discussion.
