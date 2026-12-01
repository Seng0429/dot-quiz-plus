# Hardening (Phase 7)

What protects the host server, where it lives, and which test proves it.

```mermaid
flowchart LR
  B[Browser or script] -->|handshake| O{Origin check}
  O -- other site --> X1[refused]
  O -- same host / allow-list / no Origin --> C[Socket connected]
  C -->|event| S{Payload shape and size}
  S -- too big / not an object --> X2[bad-request / payload-too-large]
  S -- ok --> R{Rate limit}
  R -- over the limit --> X3[rate-limited + retryAfterSec]
  R -- ok --> H{Session role}
  H -- wrong role --> X4[forbidden]
  H -- ok --> G[GameService]
```

| Protection | Where | Default | Test |
|---|---|---|---|
| Origin check on the handshake | `createSocketServer.ts` (`isOriginAllowed`) | same host, `ALLOWED_ORIGINS`, or no Origin | `registerGameEvents.hardening.test.ts` > origin check |
| Socket message cap | `maxHttpBufferSize` | 512 KB | `createSocketServer.ts` |
| Per-event payload cap | `registerGameEvents.ts` | `host:create` 512 KB, others 2 KB | hardening > payload size |
| `host:create` per IP | `RateLimiter` | 20 per hour | hardening > rate limits |
| Failed join / rejoin / resume per IP | `RateLimiter` (blocks even a correct PIN afterwards) | 60 per minute | hardening > rate limits |
| Join flood per IP | `RateLimiter` | 300 per minute (a class shares one IP) | hardening > rate limits |
| Answers, host commands per socket | `RateLimiter` | 20 and 40 per 10 s | hardening > rate limits |
| Safe error logs | `on()` wrapper | event name and error class only | hardening > safe error logging |
| Quiz never leaks early | views (`toPlayerView`) | answer key only from reveal | hardening > never exposed early |
| Lobby lock | `host:lock` | host toggles | `GameService` tests |
| Security headers | both `next.config.mjs` | nosniff, frame deny, referrer same-origin, permissions off | checked with `curl -I` |

## Decisions

- **IP address behind a proxy**: `x-forwarded-for` is only believed when `TRUST_PROXY=true`. Believing it by default would let anyone choose their own IP and dodge every limit.
- **Failed attempts count, successes do not**: a class of 30 joining from one Wi-Fi is normal; guessing PINs or tokens is not.
- **Fixed windows, in memory**: simple and enough for one server. With several host servers the counters would need Redis (`INCR` + `EXPIRE`), a good next step once there is more than one instance.
- **No Content-Security-Policy yet**: Next.js needs a nonce setup for its inline scripts. It deserves its own change rather than a header that breaks the pages. HSTS is left to the proxy that terminates HTTPS.
- **No payload logging**: a payload can hold a whole quiz or a player's name. Logs name the event and the error class.

## Failure isolation

The two apps share no runtime: they only exchange files. Prove it:

```bash
npm run build
npm run demo:isolation
```

It starts both apps in production mode, stops the host (the creator still serves), then restarts the host and stops the creator (the host still creates a game from a quiz file).
