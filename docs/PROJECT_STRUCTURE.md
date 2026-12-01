# Project structure template

A reusable starting layout for TypeScript applications: a backend service, a React front end, or a monorepo
that contains both. It keeps the layered idea of your original template and removes boilerplate that most projects
do not need.

**The rule that matters most: create a folder only when you have something to put in it.** An empty folder is noise,
and Git does not track empty folders anyway. The tables in section 6 say when each folder earns its place.

---

## 1. Principles

1. **Dependencies point inward.** Outer layers (HTTP, sockets, UI, databases) depend on inner layers (use cases,
   domain rules). Never the reverse.
2. **Pure logic is separated from I/O.** Rules that can be a pure function live in `domain/` and are tested without mocks.
3. **Depend on interfaces where you have two real implementations or a real boundary** (a database, a clock, an
   external API). Do not add an interface for a class that only ever has one implementation.
4. **One convention per decision.** One config location, one naming style, one test-location rule. Write them down here.
5. **Group by responsibility first, and by feature inside a folder when it grows** (`services/billing/…`).
6. **Delete what you do not use.** Nothing in this template is mandatory except `src/`, `tests/`, `README.md`,
   `.gitignore`, `package.json`, `tsconfig.json`.

---

## 2. Variant A: backend service (API, worker, real-time server)

```
my-service/
├── src/
│   ├── api/                     entry points that talk to the outside world
│   │   ├── routes/              HTTP route definitions
│   │   ├── events/              message or socket handlers (if event-driven)
│   │   └── middlewares/         auth, validation, rate limiting, error mapping
│   ├── services/                use cases: orchestrate domain + repositories
│   ├── domain/                  entities, value objects, pure business rules (no I/O)
│   ├── repositories/            data-access interfaces and implementations
│   │   ├── <name>.repository.ts       the interface (the "port")
│   │   ├── memory/                    in-memory implementation (tests, local)
│   │   └── <db-or-cache>/             real implementation (SQL, Redis, files, ...)
│   ├── integrations/            clients for third-party APIs (payment, email, LLM)
│   ├── utils/                   small pure helpers (validators, formatters)
│   ├── config/
│   │   └── env.schema.ts        the ONLY place that reads environment variables, validated at start-up
│   ├── types/                   shared types that do not belong to one module
│   └── index.ts                 composition root: builds implementations and wires them together
├── tests/
│   ├── unit/                    domain and services (mock only repositories)
│   ├── integration/             API/event handlers against real or in-memory stores
│   └── e2e/                     whole-system flows (only when you have them)
├── docs/
├── scripts/                     build, seed, deploy helpers (only if you have any)
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

**Dependency direction**

```mermaid
flowchart LR
  api["api (routes, events, middlewares)"] --> services
  services --> domain
  services --> ports["repositories (interfaces)"]
  impl["repositories/<implementation>"] -. implements .-> ports
  integrations -. used by .-> services
  index["index.ts (composition root)"] --> api
  index --> impl
```

`domain/` imports nothing from the other layers. `services/` import `domain/` and repository **interfaces**.
Only `index.ts` knows which implementation is used.

---

## 3. Variant B: front-end app (React, atomic design)

```
my-app/
├── src/
│   ├── pages/                         views, one folder per route; connect to state, no styling logic
│   │   └── HomePage/
│   │       ├── HomePage.tsx
│   │       ├── HomePage.module.scss
│   │       ├── HomePage.test.tsx
│   │       └── index.ts
│   ├── components/
│   │   ├── atoms/                     smallest pieces, props only: Button, Input, Badge
│   │   ├── molecules/                 a few atoms together: SearchField, FileDropZone
│   │   ├── organisms/                 feature blocks: Header, Leaderboard, QuestionEditor
│   │   └── templates/                 page layouts without data: ScreenLayout
│   ├── store/                         Redux Toolkit: slices, selectors, middleware
│   ├── services/                      API/socket clients, file export (the only code that does I/O)
│   ├── hooks/                         reusable hooks
│   ├── styles/                        _tokens.scss, _mixins.scss, _breakpoints.scss, global.scss
│   ├── utils/
│   ├── types/
│   ├── config/                        runtime config read from import.meta.env (one file)
│   ├── App.tsx
│   └── main.tsx
├── public/                            static files only (favicon, images, fonts), copied as is
├── tests/                             only for e2e/integration; component tests live beside the component
├── docs/
├── .env.example  .gitignore  package.json  tsconfig.json  README.md  LICENSE
```

**Import direction (enforce with a lint rule):** `pages → templates → organisms → molecules → atoms`.
A lower level never imports a higher one. `pages` talk to `store`; `components` receive data through props.
`services/` are injected into the store (for example through middleware) so components never call the network directly.

**Component folder rule:** `Component.tsx`, `Component.module.scss`, `Component.test.tsx`, `index.ts`.
Styles are CSS Modules written in SCSS; shared tokens and mixins come from `src/styles/` with `@use`.

---

## 4. Variant C: monorepo (several apps and shared code)

```
my-product/
├── apps/                  deployable front ends
│   ├── web/               follows Variant B
│   └── admin/             follows Variant B
├── services/              deployable back ends
│   └── api/               follows Variant A
├── packages/              code shared across apps and services
│   ├── contract/          shared types, schemas and validators (the agreement between pieces)
│   └── ui-tokens/         shared design tokens (only if more than one app needs them)
├── docs/                  product-level documentation (architecture, flows, decisions)
├── scripts/               repo-wide scripts (dev runner, release)
├── .github/workflows/     CI/CD (only when you set it up)
├── package.json           workspaces, shared dev scripts
├── tsconfig.base.json     shared compiler options, each package extends it
└── README.md  LICENSE  .gitignore  .env.example
```

Rules: apps never import each other; they share only through `packages/`. A package never imports from `apps/`
or `services/`. Decide one package manager for the whole repo (npm, yarn or pnpm workspaces).

---

## 5. Cross-cutting conventions

**Naming (one style, use it everywhere)**

| Kind | Pattern | Example |
|---|---|---|
| Component folder and file | PascalCase | `AnswerButton/AnswerButton.tsx` |
| Style module | same name, `.module.scss` | `AnswerButton.module.scss` |
| Service | `<name>.service.ts` | `game.service.ts` |
| Repository interface | `<name>.repository.ts` | `game.repository.ts` |
| Implementation | `<tech>-<name>.repository.ts` or folder | `redis/game.repository.ts` |
| Middleware / validator | `<name>.middleware.ts`, `<name>.validator.ts` | `auth.middleware.ts` |
| Domain entity / type | `<name>.entity.ts`, `<name>.types.ts` | `game.entity.ts` |
| Test | same name plus `.test.ts(x)` | `game.service.test.ts` |
| Redux slice | `<name>.slice.ts` | `session.slice.ts` |
| Hook | `use<Name>.ts` | `useCountdown.ts` |

**Tests**
- Backend: tests live in `tests/{unit,integration,e2e}/` and mirror the `src/` folder names.
- Front end: component and hook tests live **beside** the file they test.
- Test behaviour, not implementation. The same contract test suite runs against every implementation of an interface.

**Configuration**
- One validated config module. Nothing else reads `process.env` or `import.meta.env`.
- `.env.example` lists every variable with a safe example value. Real `.env` files are never committed.
- Do not keep a second JSON config next to the env schema; two sources of truth drift apart.

**Logging:** log to stdout (the platform collects it). No `logs/` folder in the repo.

**Documentation:** `README.md` (what it is, how to run, how to test), `docs/architecture.md`, `docs/decisions.md`
(short records of "we chose X because Y"). Add `docs/api.md` or `docs/user-guide.md` only when there is an audience for them.

---

## 6. Folder-by-folder: keep, or delete?

| Folder or file | Keep when | Delete when |
|---|---|---|
| `src/api/routes` | you expose HTTP endpoints | no HTTP (pure socket or worker) |
| `src/api/events` | you handle sockets, queues or webhooks | request/response only |
| `src/api/middlewares` | any cross-cutting request logic (auth, limits, errors) | nothing to share |
| `src/services` | there is any use-case logic | the app is a thin pass-through |
| `src/domain` | there are real rules to test in isolation | the app only moves data |
| `src/repositories` | you store or fetch data (database, cache, files) | no persistence |
| `src/integrations` | you call third-party APIs | none |
| `src/utils` | you have genuinely generic helpers | helpers belong to one module (move them there) |
| `src/config` | always (env validation) | never |
| `src/types` | types are shared across modules | each type has one owner |
| `tests/e2e` | you have full-flow tests | none yet |
| `migrations/` | you use a relational database with schema changes | no database, or a schema-less store |
| `scripts/` | you have repeatable tasks (seed, release) | none |
| `docs/` | always (at least README-level docs) | never |
| `public/` | front end with static assets | server only |
| `.github/workflows` | CI/CD is set up | not yet |
| `LICENSE` | the code is shared or open-source | private and internal |

## 7. What was removed from the original template, and why

| Removed or changed | Reason |
|---|---|
| `.github/extensions/.yarnrc.yml` | project-specific; not needed in a general template |
| root `config/*.json` next to `src/config` | two config sources drift; one validated env module is enough |
| `logs/` | logs go to stdout, not into the repo |
| `migrations/` | only relevant to relational databases; now optional |
| `public/css/main.css`, `public/fonts/*.scss` | styles belong with components (CSS Modules/SCSS); `public/` is for static files |
| `models/user.model.ts`, `product.model.ts` | sample entities; replaced by `domain/` for rules and entities |
| `docs/DESIGN_DOCUMENTS/auth-service.md`, `USER_GUIDE.md`, `API_DOCS.md` | optional, add when needed |
| `tests/e2e/playwright.config.ts` | tool-specific; add when you adopt e2e |
| `scripts/build/package-builder.ts`, `deploy/production-deploy.sh` | sample scripts |
| "Generated by Copilot Assistant" footer | boilerplate |

**Added:** `domain/`, `repositories/` (interfaces + implementations), `integrations/`, `api/events/`, atomic-design front end,
monorepo layout, naming table, dependency rules.

---

## 8. SOLID in this structure

| Principle | Where it shows up |
|---|---|
| **Single responsibility** | handler → service (one use case) → domain (one rule) → repository (one kind of storage) |
| **Open / closed** | add a new rule, provider or store by adding a file and registering it, not by editing existing logic |
| **Liskov substitution** | every implementation of a repository passes the same contract tests, so they are interchangeable |
| **Interface segregation** | small interfaces per need (`GameStateRepository`, `LeaderboardRepository`), not one giant store; small component props |
| **Dependency inversion** | services depend on repository interfaces; `index.ts` injects the real implementations |

SOLID is a guide, not a goal. If an abstraction has one implementation and no boundary, leave it out until it is needed.

## 9. Checklist for a new project

- [ ] Pick the variant (A, B or C) and delete the others from this document.
- [ ] Create only the folders you need today.
- [ ] Add `env.schema.ts` and `.env.example` first.
- [ ] Set up lint rules for import direction and naming.
- [ ] Write the first test before the second feature.
- [ ] Put this file at `docs/PROJECT_STRUCTURE.md` and keep it current when you change a convention.
