/**
 * Fixed-window rate limiter. Small on purpose: one Map, no timers (old keys are swept when the map grows).
 * The clock is injected so tests never wait.
 *
 *   const limiter = new RateLimiter({ limit: 5, windowMs: 60_000, now });
 *   const result = limiter.hit('1.2.3.4');   // { allowed: true } or { allowed: false, retryAfterSec }
 */
export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSec: number };

export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  now?: () => number;
  /** Sweep expired keys once the map holds more than this many. */
  maxKeys?: number;
}

export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  private readonly now: () => number;
  private readonly maxKeys: number;

  constructor(private readonly options: RateLimiterOptions) {
    this.now = options.now ?? Date.now;
    this.maxKeys = options.maxKeys ?? 10_000;
  }

  /** Counts one attempt for `key`. */
  hit(key: string): RateLimitResult {
    const time = this.now();
    if (this.hits.size > this.maxKeys) this.sweep(time);
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= time) {
      this.hits.set(key, { count: 1, resetAt: time + this.options.windowMs });
      return { allowed: true };
    }
    entry.count += 1;
    if (entry.count <= this.options.limit) return { allowed: true };
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - time) / 1000)) };
  }

  /** Checks without counting (used to block a caller who already failed too often). */
  peek(key: string): RateLimitResult {
    const time = this.now();
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= time || entry.count < this.options.limit) return { allowed: true };
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - time) / 1000)) };
  }

  private sweep(time: number): void {
    for (const [key, entry] of this.hits) if (entry.resetAt <= time) this.hits.delete(key);
  }
}

/** Minimal shape of a socket handshake, so this file needs no socket.io import. */
export interface HandshakeLike {
  address: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * The caller's IP. `x-forwarded-for` is only believed when the operator says a proxy sits in front
 * (TRUST_PROXY=true); otherwise anyone could pick their own "IP" and dodge the limits.
 */
export function clientIp(handshake: HandshakeLike, trustProxy: boolean): string {
  if (trustProxy) {
    const header = handshake.headers['x-forwarded-for'];
    const first = (Array.isArray(header) ? header[0] : header)?.split(',')[0]?.trim();
    if (first) return first;
  }
  return handshake.address;
}
