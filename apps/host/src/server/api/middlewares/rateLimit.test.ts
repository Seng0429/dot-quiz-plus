/**
 * @jest-environment node
 */
import { RateLimiter, clientIp } from './rateLimit';

describe('RateLimiter', () => {
  let time = 1_000;
  const make = (limit = 3, windowMs = 10_000) => new RateLimiter({ limit, windowMs, now: () => time });
  beforeEach(() => {
    time = 1_000;
  });

  it('allows up to the limit, then blocks with a retry time', () => {
    const limiter = make();
    expect([1, 2, 3].map(() => limiter.hit('a').allowed)).toEqual([true, true, true]);
    time += 4_000;
    expect(limiter.hit('a')).toEqual({ allowed: false, retryAfterSec: 6 });
  });

  it('counts each key separately', () => {
    const limiter = make(1);
    limiter.hit('a');
    expect(limiter.hit('a').allowed).toBe(false);
    expect(limiter.hit('b').allowed).toBe(true);
  });

  it('starts a new window after it expires', () => {
    const limiter = make(1);
    limiter.hit('a');
    expect(limiter.hit('a').allowed).toBe(false);
    time += 10_000;
    expect(limiter.hit('a').allowed).toBe(true);
  });

  it('peek does not count', () => {
    const limiter = make(2);
    limiter.hit('a');
    expect(limiter.peek('a').allowed).toBe(true);
    expect(limiter.peek('a').allowed).toBe(true);
    limiter.hit('a');
    expect(limiter.peek('a').allowed).toBe(false);
  });

  it('sweeps expired keys when the map grows', () => {
    const limiter = new RateLimiter({ limit: 1, windowMs: 1_000, now: () => time, maxKeys: 2 });
    limiter.hit('a');
    limiter.hit('b');
    limiter.hit('c');
    time += 2_000;
    expect(limiter.hit('d').allowed).toBe(true);
    expect((limiter as unknown as { hits: Map<string, unknown> }).hits.size).toBe(1);
  });
});

describe('clientIp', () => {
  const handshake = { address: '10.0.0.5', headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } };
  it('ignores x-forwarded-for unless a proxy is trusted', () => {
    expect(clientIp(handshake, false)).toBe('10.0.0.5');
  });
  it('uses the first forwarded address when a proxy is trusted', () => {
    expect(clientIp(handshake, true)).toBe('203.0.113.9');
  });
  it('falls back to the socket address when the header is missing', () => {
    expect(clientIp({ address: '10.0.0.5', headers: {} }, true)).toBe('10.0.0.5');
  });
});
