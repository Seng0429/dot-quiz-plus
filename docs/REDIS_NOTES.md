# Redis notes (what dotQuiz uses, and why)

Redis is an **in-memory key-value store that lives outside your Node process**. Think of a `Map` that survives a restart
of your server and can be shared by several servers. Every key can **expire by itself**.

dotQuiz uses it for one thing: keeping **live game state** (players, current phase, answers, scores) so that a server
restart does not end a game. Quizzes are never stored for good: the host imports a file, the game lives for hours at most.

## Where it plugs in

```mermaid
flowchart LR
  subgraph "apps/host (one Node process)"
    S["GameService<br/>(rules, no I/O)"] --> I["GameRepository<br/>(interface)"]
    I --> M["MemoryGameRepository<br/>tests and quick local runs"]
    I --> R["RedisGameRepository<br/>GAME_STORE=redis"]
  end
  R --> RD[("Redis")]
```

`GameService` only knows the interface. Both repositories run the **same contract tests**
(`gameRepositoryContract.ts`), so switching store cannot change how a game behaves.

## Keys

| Key | Type | Holds | Lives |
|---|---|---|---|
| `dotquiz:game:{id}` | STRING | the whole game as JSON (players, scores, answers, quiz) | 6 h after the last change; 1 h once the game has ended |
| `dotquiz:pin:{pin}` | STRING | the game id for a 6-digit PIN | same as its game |

### Why one JSON string, and not a HASH + sorted set per game?

The first plan (`ROADMAP_DETAILS.md`, section 7) sketched a richer layout: a HASH for the game, a **sorted set (ZSET)**
for the leaderboard, a HASH per question for answers. That layout is faster for very large games, but it would have meant
rewriting the rules around Redis commands, and the rules (scoring, ranking, phases) are already pure functions with
tests. So the decision was: **keep one rule engine, store the whole game, make every change a transaction.**

The cost: each change rewrites the game's JSON (a few KB for 200 players). That is fine at this scale.
If you ever host thousands of players in one game, that is the moment to move the leaderboard into a ZSET
(`ZINCRBY` to add points, `ZREVRANGE ... WITHSCORES` for the top N) and answers into a HASH (`HSET`), and to run the closing
of a question as a Lua script. The `GameRepository` interface is where that change would stay contained.

## Commands used, and what each one does

| Command | Where | What it does and why |
|---|---|---|
| `SET key value EX seconds NX` | `create` | Write the key **only if it does not exist** (`NX`) and make it **expire** (`EX`). Used for the PIN first (two games can never share a PIN), then the game. If the game key exists, the PIN is removed again. |
| `GET key` | `findById`, `findByPin`, `update` | Read a value. `findByPin` is two reads: PIN to id, then id to game. |
| `WATCH key` | `update` | "Tell me if this key changes before I write." Starts an **optimistic lock**. |
| `MULTI` ... `EXEC` | `update` | Queue commands and run them as one atomic step. If the watched key changed since `WATCH`, `EXEC` runs **nothing** and returns `null`. |
| `UNWATCH` | `update` | Drop the watch when we decide not to write (game missing, or the change threw). |
| `EXPIRE key seconds` | `update` | Refresh the PIN key's time limit so it always lives exactly as long as its game. |
| `DEL key` | `delete` | Remove a key. |
| `SCAN cursor MATCH pattern COUNT n` | `listIds` | Walk the keys a page at a time **without blocking Redis**. (`KEYS` would freeze Redis for everyone while it scans. Never use it on a real server.) |
| `TTL key` | tests only | How many seconds are left before a key expires. |

## How a change stays safe: optimistic locking

Everything that changes a game (a player joins, an answer arrives, a question closes) goes through
`GameRepository.update(id, change)`:

```mermaid
sequenceDiagram
  participant A as Server code
  participant R as Redis
  A->>R: WATCH game:{id}
  A->>R: GET game:{id}
  Note over A: run change(game) in Node (the real rules)
  A->>R: MULTI, SET game:{id} (with EX), EXPIRE pin:{pin}, EXEC
  alt nobody else touched the key
    R-->>A: OK (written)
  else someone else wrote first
    R-->>A: null (nothing written)
    Note over A: read again and retry (up to 25 times)
  end
```

That is why "the timer fires" and "the last player answers" at the same moment cannot both close a question: one commits,
the other sees the change on its next try and finds the question already closed.

**One connection, one transaction at a time.** `WATCH` belongs to the connection, not to a call. If two transactions were
interleaved on one connection, one `EXEC` would clear the other's watch. So `RedisGameRepository` queues its transactions.
Two *servers* each have their own connection, and Redis's own `WATCH` protects them from each other
(`RedisGameRepository.test.ts` proves it, and fails if `WATCH` is removed).

## Expiry (TTL)

- Every key gets a time limit when it is written. An abandoned game disappears by itself; no cleanup job exists.
- Active game: **6 hours** after its last change. Ended game: **1 hour**, so a refresh on the results screen can still
  download the results.
- The results file is built on request from the stored game; it is not kept anywhere else.

## Restart recovery

On start-up the server calls `GameService.recoverAll()`:

1. `SCAN` finds every game key.
2. Each player is marked **offline** (their sockets died with the old process).
3. For games that are not finished, the timer is set again from the stored deadline. A question whose time ran out while the
   server was down closes immediately.
4. Browsers reconnect by themselves (Socket.IO retries), then send the token they saved in `sessionStorage`
   (`host:resume` / `player:rejoin`). Players flip back to online.

## Run it

```bash
docker compose up -d redis           # starts redis:7-alpine on port 6379
GAME_STORE=redis npm run dev:host    # games now survive restarts of the host

docker compose up -d redis && npm test         # the Redis tests need a Redis
SKIP_REDIS_TESTS=1 npm test                    # or skip them on purpose
```

Useful commands to look around while a game is running:

```bash
docker compose exec redis redis-cli --scan --pattern 'dotquiz:*'
docker compose exec redis redis-cli ttl dotquiz:pin:123456
docker compose exec redis redis-cli get dotquiz:game:<id>
```

## Hosting later

A free hosted Redis (for example Upstash, or Redis on a small VPS) is enough. Use `rediss://` (TLS) and a password in
`REDIS_URL`, keep Redis off the public internet, and remember the data is temporary by design.
