# dotQuiz v3: requirements, decisions and roadmap

Status: **plan, nothing built yet.** Items marked **[confirm]** are my assumptions; please accept or change them
before Phase 0 starts.

## 1. What v3 must do (your requirements, numbered)

| # | Requirement |
|---|---|
| R1 | The host **imports a quiz JSON file**. The app **verifies the format**. Only a valid file lets the host start a game. |
| R2 | After starting, the host screen shows the **game code (PIN) and a QR code** so others can join. |
| R3 | After **every question**, the app calculates and shows the **current leaderboard**. |
| R4 | At the end, the app **exports a JSON result file** the host can save: per question, how many people chose each option (A, B, C…), plus the **final leaderboard**. |
| R5 | **Rejoin** works for players (and the host) after a refresh, sleep or dropped connection. |
| R6 | If host and joiner type the **same URL**, the system must still know who is the host. |
| R7 | The imported quiz JSON must **not be exposed** to joiners. |
| R8 | **Two apps in one monorepo:** one for **game hosting** (import, run, export results), one for **quiz creation** (build a quiz, export JSON). |
| R9 | **No quiz database.** Users keep their own quiz JSON. Redis is used only for temporary game state, leaderboard and statistics. |
| R10 | Built in **your structure and habits**: atomic design components (atoms, molecules, organisms), views/pages, **CSS Modules with SCSS**, **no Tailwind**, **TypeScript everywhere**, **Redux Toolkit**, **Jest + React Testing Library**. |
| R11 | **Keep the existing project** (v2 stays intact), open-source friendly, minimal hosting cost. |

## 2. Decisions so far

| Decision | Choice | Source |
|---|---|---|
| Repo layout | Monorepo: a hosting app and a creator app | you |
| Styling | CSS Modules, written in SCSS (`*.module.scss`) | you |
| Language | TypeScript on client **and** server (the v2 server is plain `.mjs`, so it gets converted) | you |
| State | Redux Toolkit | you |
| Tests | Jest + React Testing Library | you |
| Game state | Redis, used only for temporary leaderboard calculation and final statistics. You want to learn it. | you |

Assumptions I am making **[confirm]**:

| # | Assumption | Why | Alternative |
|---|---|---|---|
| A1 | Keep the **micro frontend shell** from v2 and have two remotes: `game` (host + player screens) and `creator`. | It keeps your independence story: stop one app and the other still works. | Drop the shell and run two plain apps linked by URLs. |
| A2 | The **player screen lives in the game app** (`/play`), the host screens at `/host`. | Same real-time code, one socket layer. | A third `player` app with a tiny bundle for phones. |
| A3 | v3 is built in a **new folder (`dotquiz/`) copied from v2**; v2 and its zip stay untouched. | "Keep this project." You have no git history in this workspace, so a copy is the safest backup. | Rename and refactor v2 in place. |
| A4 | Build the engine on a **`GameStore` interface**: first an in-memory version (Phase 2), then Redis (Phase 5). | The game logic gets correct and tested before Redis adds complexity, and you still learn Redis properly. | Redis from day one. |
| A5 | The host's **secret token** lives in `sessionStorage` (per tab). Closing the tab means the host cannot resume. | Safest default. | Store it in `localStorage` ("remember this device"), or show a one-time **recovery code**. |
| A6 | **Quiz JSON never goes into any database.** It is held only for the life of the game, in Redis with a TTL, and deleted after the result export window. | R7, R9. | Hold it only in the game-server process memory. |
| A7 | The **AI generator stays** as an optional service, used only by the creator app. | It already exists and is tested. | Remove it from v3. |
| A8 | **Late joiners** are allowed by default, with a host toggle to **lock the lobby** after the first question. | Matches v2; the lock is the protection against uninvited guests. | Always lock after start. |

## 3. Architecture

```mermaid
flowchart TB
  subgraph browser["Browser"]
    shell["shell (routing, loads remotes)"]
    creator["creator remote<br/>build quiz, AI draft, export quiz.json"]
    game["game remote<br/>/host: import, lobby, run, export results<br/>/play: join and answer"]
  end
  gs["game-server (TypeScript, Socket.IO)<br/>validates JSON, runs the game"]
  redis[("Redis<br/>temporary game state only")]
  ai["ai-service (optional)"]
  llm[("LLM provider")]
  file1[/"quiz.json on the user's disk"/]
  file2[/"results.json on the host's disk"/]

  shell --> creator
  shell --> game
  creator -- "download" --> file1
  file1 -- "host imports" --> game
  game <-- "socket" --> gs
  gs <--> redis
  gs -- "download" --> file2
  creator -. "optional" .-> ai
  ai --> llm
```

What is **not** here any more: PostgreSQL, quiz-api, and any server-side quiz library. The game server is the only
backend required to play.

### Repo layout (monorepo, your atomic-design structure) **[confirm names]**

```
dotquiz/
  apps/
    shell/                      micro frontend host (routing only)
    game/                       host + player UI
      src/
        pages/                  views: HostImportPage, HostLobbyPage, HostQuestionPage, ...
          HostImportPage/
            HostImportPage.tsx
            HostImportPage.module.scss
            HostImportPage.test.tsx
        components/
          atoms/                Button, Input, Badge, AnswerShape, Spinner
          molecules/            FileDropZone, PinDisplay, PlayerChip, AnswerButton, CountdownBar
          organisms/            Lobby, QuestionBoard, Leaderboard, ResultChart, ImportReport
          templates/            ScreenLayout, HostLayout, PlayerLayout
        store/                  Redux Toolkit: slices, selectors, socketMiddleware
        services/               socketClient, fileExport
        hooks/
        styles/                 _tokens.scss, _mixins.scss, _breakpoints.scss
        types/
    creator/                    same folder pattern: QuizListPage, QuizEditorPage, organisms/QuestionEditor
  services/
    game-server/
      src/
        engine/                 pure game rules: phases, scoring, leaderboard (no I/O)
        store/                  GameStore interface, MemoryGameStore, RedisGameStore
        socket/                 event handlers, auth (host/player), rate limits
        results/                build the session result
        validation/             wraps the contract validator
    ai-service/                 unchanged
  packages/
    contract/                   TypeScript: quiz schema + validator, session-result schema, shared types
    ui-tokens/                  shared SCSS tokens (optional)
  docs/
```

The key design rule: `engine/` has **no Redis and no sockets inside**. It takes the current state and an event and
returns the new state. That makes it trivial to test with Jest.

## 4. The main flow

```mermaid
sequenceDiagram
  autonumber
  actor H as Host
  participant HA as Host app (browser)
  participant GS as game-server
  participant R as Redis
  actor P as Player

  H->>HA: choose quiz.json
  HA->>HA: quick client check (size, is JSON)
  HA->>GS: host:create { quiz }
  GS->>GS: validate with contract (reject with a list of problems)
  alt invalid
    GS-->>HA: errors: Question 3 has no correct answer
    HA-->>H: show the problem list, no game created
  else valid
    GS->>R: save game, quiz, hostTokenHash (TTL)
    GS-->>HA: { pin, hostToken } (token shown once)
    HA-->>H: lobby with PIN and QR
  end
  P->>GS: player:join { pin, name }
  GS->>R: reserve name, create player, store tokenHash
  GS-->>P: { playerToken }
  H->>GS: host:next (start)
  loop each question
    GS->>R: set phase, phaseEndsAt
    P->>GS: player:answer { choice }
    GS->>R: store answer, count option
    GS->>GS: all answered or time up
    GS->>R: score players, update leaderboard, save per-option counts
    GS-->>HA: leaderboard after this question
    GS-->>P: own result and rank
  end
  GS->>R: build session result (kept for a short window)
  GS-->>HA: results.json
  H->>HA: Download results
```

## 5. How the app knows who is the host (R6, R7)

**The URL never decides the role. A secret does.**

```mermaid
flowchart TD
  A["Someone opens the site"] --> B{"Which route?"}
  B -- "/host" --> C["Import page. Everyone sees the same empty page."]
  B -- "/play" --> D["Join form"]
  C --> E["Uploads a quiz JSON"] --> F["Server creates a NEW game and returns a hostToken"]
  F --> G["That browser tab holds the token. Only it can control that game."]
  D --> H["Enters PIN and name"] --> I["Server returns a playerToken. Player role only."]
  G -.-> J["Every host action must carry hostToken. Server checks it against the stored hash."]
```

Rules the server enforces:

1. **Roles are created by actions, not by pages.** Whoever creates a game by uploading a quiz becomes **that game's** host
   and receives a random 256-bit `hostToken`. Whoever joins with a PIN becomes a **player** in that game.
2. **Tokens are bound to the socket after authentication.** `socket.data.role` and `socket.data.gameId` are set on
   success. Host events (`host:next`, `host:kick`, `host:end`, `host:lock`) are rejected unless the socket role is host
   for that game.
3. **Tokens are stored hashed** (SHA-256) in Redis, so someone who can read Redis cannot hijack a game.
4. **A joiner who opens `/host`** just sees the import page. If they upload their own JSON they create **their own**
   game. They get no access to anyone else's game or JSON.
5. **A host who opens `/play`** joins as a player like anyone else. Host and player tokens are stored under different keys.
6. **Knowing the PIN gives player access only.** It never reveals the quiz.

| Threat | Defence |
|---|---|
| Joiner emits host events from the browser console | role check on the server, token required |
| Joiner guesses a PIN | PIN gives only player access; rate-limit joins per IP; lobby lock |
| Reading the quiz JSON through the API | no endpoint returns it; players receive a projection without answers |
| Reading Redis | private network, password, TLS; tokens stored hashed; TTL on every key |
| Host loses the token | resume impossible by default (A5); optional recovery code |

## 6. Rejoin (R5)

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant GS as game-server
  participant R as Redis
  Note over C: Player refreshes, phone sleeps, Wi-Fi drops
  C--xGS: socket disconnected
  GS->>R: mark player offline (score and streak stay)
  C->>GS: auto-reconnect (backoff), then player:rejoin { pin, playerToken }
  GS->>R: compare hash(playerToken) with stored hash
  alt match
    GS->>R: mark online, attach new socket
    GS-->>C: current state for the current phase
  else no match or game gone
    GS-->>C: error, client clears the saved token and shows the join form
  end
```

- Tokens live in `sessionStorage` (A5), so one browser tab is one identity.
- The host rejoins with `host:resume { pin, hostToken }` in the same way.
- Because state is in Redis (Phase 5), a **server restart** also survives: on startup the server reloads active games
  and **reschedules their phase timers** from the stored `phaseEndsAt`.
- Players who stay offline are skipped when deciding if "everyone has answered", so one asleep phone cannot stall a round.
- The host sees offline players greyed out; the host can kick them.

## 7. Redis in plain language (you said you do not know it yet)

Redis is an **in-memory key-value store** that is very fast. Think of it as a shared `Map` that lives outside your
Node process, so several processes (or a restarted process) can see the same data. Each key can **expire** by itself.

| Redis type | Plain meaning | Used here for |
|---|---|---|
| **String** | one value | the imported quiz JSON |
| **Hash** | an object of fields | game meta, players, per-question answers and option counts |
| **Set** | unique members | taken nicknames (case-insensitive) |
| **Sorted set (ZSET)** | members ranked by score | **the leaderboard**: `ZINCRBY` adds points, `ZREVRANGE` gives the top N |
| **TTL** (`EXPIRE`) | auto-delete after N seconds | games vanish by themselves, replacing the cleanup timer |
| **MULTI / Lua** | run several commands as one atomic step | closing a question so two answers or two closers cannot corrupt a score |

Key layout (the `{pin}` braces keep one game's keys together if you ever use Redis Cluster):

```
game:{pin}                 HASH   phase, qIndex, phaseEndsAt, questionStartedAt, lobbyLocked, createdAt, hostTokenHash
game:{pin}:quiz            STRING the validated quiz JSON (never sent to players)
game:{pin}:players         HASH   playerId -> {name, tokenHash, connected}
game:{pin}:names           SET    lower-cased nicknames
game:{pin}:board           ZSET   playerId -> score          (the leaderboard)
game:{pin}:streak          HASH   playerId -> current streak
game:{pin}:correct         HASH   playerId -> correct answers so far
game:{pin}:q:{i}:answers   HASH   playerId -> "choice:timestampMs"
game:{pin}:q:{i}:counts    HASH   optionIndex -> number of players  (HINCRBY)
game:{pin}:result          STRING final session result JSON (short TTL, so the host can download again)
```

How a question ends (the calculation you wanted Redis for):

1. Take a lock: `SET game:{pin}:q:{i}:closing 1 NX EX 10`. Only one closer wins.
2. Read all answers with `HGETALL …:q:{i}:answers`.
3. In Node, compute each player's points from the server timestamps (the engine function, easy to test).
4. Write once, atomically (`MULTI`): `ZINCRBY …:board`, update streaks, set phase to `reveal`.
5. Read the top N with `ZREVRANGE … WITHSCORES` and broadcast.

TTLs: active game 6 hours; after `ended`, keep the result for 1 hour so a refresh does not lose the download; then expire.

Local setup is one line in `docker-compose.yml` (`redis:7-alpine`), and a free hosted tier is enough for hosting later.
The `MemoryGameStore` gives the same behaviour with no Redis, for unit tests and quick local runs.

## 8. Results export (R4)

Built from the counts already in Redis, so it costs almost nothing. Filename: `dotquiz-results-<quiz-title>-<date>.json`.

```json
{
  "format": "dotquiz.session-result",
  "version": 1,
  "game": {
    "id": "b7e1c0f2-4f5e-4d0e-9a53-6d1a1b2c3d4e",
    "quizTitle": "General Knowledge Showdown",
    "startedAt": "2026-12-01T09:00:12.000Z",
    "endedAt": "2026-12-01T09:14:40.000Z",
    "playerCount": 12
  },
  "questions": [
    {
      "number": 1,
      "text": "Which planet is known as the Red Planet?",
      "options": [
        { "label": "A", "text": "Venus",   "count": 1, "correct": false },
        { "label": "B", "text": "Mars",    "count": 9, "correct": true  },
        { "label": "C", "text": "Jupiter", "count": 1, "correct": false },
        { "label": "D", "text": "Mercury", "count": 0, "correct": false }
      ],
      "noAnswer": 1,
      "correctPercent": 75,
      "averageResponseMs": 6400
    }
  ],
  "leaderboard": [
    { "rank": 1, "name": "Ana", "score": 8450, "correctAnswers": 7, "bestStreak": 5 }
  ]
}
```

Decisions: the file uses a random `game.id`, **not the PIN** (PINs get reused). It contains only nicknames and aggregated
numbers, no tokens or IDs. It is sent **only to the host's socket**. A schema and validator for it lives in
`packages/contract`, so tests can check every export.

## 9. Frontend conventions (your habits, written as rules)

- **Atomic design:** atoms (no logic, props only) → molecules (a few atoms) → organisms (feature blocks) → templates
  (page layouts) → pages (views that connect to the store). Imports go **down only**: pages → templates → organisms →
  molecules → atoms. A lint rule (`eslint-plugin-boundaries` or import restrictions) can enforce it.
- **One folder per component:** `Component.tsx`, `Component.module.scss`, `Component.test.tsx`, optional `index.ts`.
- **Styling:** CSS Modules in SCSS. Learning targets: variables and maps, `@use`/`@forward` partials, mixins and
  functions, nesting (max 3 levels), a breakpoint mixin. Design tokens as CSS custom properties for runtime theming;
  SCSS for authoring. No Tailwind, no inline style objects except for dynamic values.
- **State (Redux Toolkit):** slices `session` (role, tokens, pin), `game` (server state projection), `connection`, plus
  `quizDraft` in the creator. A **socket middleware** turns socket events into actions, so components never touch the
  socket directly. Selectors are tested separately.
- **TypeScript:** `strict: true`; shared types come from `packages/contract`; no `any`.
- **Tests (Jest + RTL):** components are tested by behaviour (what the user sees and does), the engine by pure unit
  tests, the server by Jest integration tests with a socket client. Style imports are mocked with `identity-obj-proxy`.
- **Naming:** PascalCase components, camelCase functions, one export per file where practical.

## 10. Roadmap

```mermaid
flowchart LR
  P0["Phase 0<br/>Setup"] --> P1["Phase 1<br/>Contract and schemas"]
  P1 --> P2["Phase 2<br/>Engine and memory store"]
  P2 --> P3["Phase 3<br/>Host app"]
  P2 --> P4["Phase 4<br/>Player and rejoin"]
  P3 --> P5["Phase 5<br/>Redis store"]
  P4 --> P5
  P1 --> P6["Phase 6<br/>Creator app"]
  P5 --> P7["Phase 7<br/>Hardening"]
  P6 --> P7
  P7 --> P8["Phase 8<br/>Docs and open source"]
```

Sizes: S = a few hours, M = about a day, L = more than a day. Each phase ends with passing tests you can run yourself.

### Phase 0: Setup (S)
- Copy v2 to `dotquiz/`; leave v2 untouched. Remove quiz-api and Postgres from the game path.
- Set up TypeScript (strict), Jest + RTL + jsdom, SCSS modules, the atomic folder skeleton, import-direction lint rule.
- Add Redis to `docker-compose.yml` (used from Phase 5).
- **Done when:** `npm run dev` shows empty shell + two remotes; `npm test` runs one sample test in each workspace.

### Phase 1: Contract and schemas (S)
- Convert `packages/contract` to TypeScript: quiz validator (keep the same rules and error messages), types, **session-result** schema.
- Add a **validation report** that returns **all** problems at once (not just the first), so the host sees a list.
- **Done when:** unit tests cover valid files, each error case, oversized input, and the result schema.

### Phase 2: Engine and in-memory store (M)
- Port the game rules to pure functions in `engine/` (phases, scoring, leaderboard, per-option counts, early end).
- `GameStore` interface + `MemoryGameStore`.
- Socket handlers: `host:create {quiz}`, tokens (hashed), `host:next`, `host:kick`, `host:lock`, `host:end`, `player:join`,
  `player:rejoin`, `host:resume`, `player:answer`; build the session result.
- **Done when:** Jest tests cover scoring table, streaks, leaderboard order and ties, option counts, role checks
  (a player cannot call host events), a full simulated game, and a result that passes the schema.

### Phase 3: Host app (M)
- Pages: import, lobby (PIN, QR, players), question, reveal, leaderboard, final + **Download results**.
- Organisms/molecules/atoms per the structure; SCSS modules; RTK slices and socket middleware.
- Import UI: drag and drop, shows the list of problems, never starts on an invalid file.
- **Done when:** RTL tests for import errors and success, lobby updates, leaderboard after each question, results download.

### Phase 4: Player screens and rejoin (M)
- Join form, waiting, answer buttons, result, final rank; reconnect with backoff; rejoin with token.
- **Done when:** tests for refresh mid-question (same score), duplicate nickname, wrong PIN, kicked player, host-away banner.

### Phase 5: Redis store (L, the main learning phase)
- Implement `RedisGameStore` with the key layout above; atomic question closing; TTLs; startup recovery that reschedules timers.
- Run the **same store contract tests** against both Memory and Redis.
- **Done when:** the full simulated game passes on Redis; killing and restarting the game-server mid-game resumes it;
  keys expire as expected; a short "Redis notes" doc explains every command used.

### Phase 6: Creator app (M)
- Quiz list (local drafts), editor, import/export JSON, optional AI draft; autosave draft in the browser (`localStorage`/IndexedDB).
- **Done when:** RTL tests for building, validating and exporting a quiz; the exported file is accepted by the host app.

### Phase 7: Hardening (S/M)
- Rate limits on `host:create` and `player:join`, payload size cap, lobby lock, safe error messages, no payload logging.
- **Failure-isolation test/demo:** stop the creator and the AI service, a game still runs; stop the game app, the creator still works.
- **Done when:** a test proves a player cannot read the quiz or the answer key before the reveal.

### Phase 8: Docs and open source (S)
- README with one-command start, LICENSE (MIT), `SECURITY.md`, "no affiliation with Kahoot" note, updated diagrams
  (`docs/` set), design trade-offs page, interview Q&A.
- **Done when:** a new person can clone, run, and host a game in five minutes.

## 11. Risks and open questions

| # | Item | Impact | Default if you do not decide |
|---|---|---|---|
| Q1 | Do you want to keep the shell and micro frontends (A1)? | structure of Phase 0, 3, 6 | keep (more to learn, matches your earlier goal) |
| Q2 | Host token storage (A5): tab only, remember on device, or recovery code | what happens if the host closes the tab | tab only |
| Q3 | Max quiz file size and question count | validation limits | 256 KB and 50 questions |
| Q4 | Late joiners and lobby lock (A8) | who can join mid-game | allowed, with a lock toggle |
| Q5 | Should the host app also let the host open the player view in the same browser for testing? | developer convenience | yes, in separate tabs |
| Q6 | Are screenshots and a hosted demo needed for the open-source release? | Phase 8 scope | no, text docs only |
| R1 | Redis timers: one game-server instance owns each game's timers | scaling beyond one instance needs a lock | run one instance; document it |
| R2 | JSON import is untrusted input | memory and CPU abuse | size cap, validator, rate limit |
| R3 | Jest with Module Federation and SCSS modules needs configuration | Phase 0 may take longer | test components in isolation, mock style imports |

## 12. Interview angles this plan gives you

- **Separation proof:** one app imports and runs, the other creates; stopping one does not stop the other.
- **Zero database by design:** user-owned JSON; Redis only for short-lived state.
- **Security reasoning:** roles come from secrets, not URLs; tokens stored hashed; players never receive the answer key early.
- **Real-time engineering:** server-authoritative scoring, rejoin, restart recovery, atomic updates in Redis.
- **Engineering habits:** a pure engine with unit tests, store contract tests across two implementations, atomic design,
  documented trade-offs.
