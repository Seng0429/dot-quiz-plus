# Security policy

## Reporting a vulnerability

Please do **not** open a public issue for a security problem.
Report it privately through GitHub's "Report a vulnerability" button (Security tab) on this repository,
or email the maintainer. Include what you found, how to reproduce it, and the version or commit.
You will get a first reply within a few days. Please allow time for a fix before sharing details publicly.

## What is protected

- Host and player roles come from secret tokens (stored hashed), never from URLs or anything the client claims.
- The imported quiz and its answer key are never sent to players before the reveal.
- Rate limits, message size caps, an origin check and payload-free logs protect the live server.

Details and the tests that prove each point: [docs/HARDENING.md](docs/HARDENING.md).

## Known limits

- Rate-limit counters live in memory, so they are per server instance.
- No Content-Security-Policy yet; HTTPS and HSTS are expected from your reverse proxy or host.
- Game state in Redis is not encrypted; use a private Redis with a password (`REDIS_URL`) in production.
- Set `TRUST_PROXY=true` only behind a proxy you control.
