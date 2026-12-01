import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** A new secret: 256 random bits, URL-safe. Given to its owner once, never stored as is. */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/** What we store instead of the token, so reading the store does not let anyone act as the owner. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Compares a token someone sent with a stored hash without leaking timing information. */
export function tokenMatches(token: unknown, storedHash: string): boolean {
  if (typeof token !== 'string' || token.length === 0 || token.length > 200) return false;
  const given = Buffer.from(hashToken(token), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return given.length === stored.length && timingSafeEqual(given, stored);
}

/** A 6-digit game code. `randomInt` is passed in so tests can control it. */
export function generatePin(randomInt: (maxExclusive: number) => number): string {
  return String(randomInt(1_000_000)).padStart(6, '0');
}
