import { z } from 'zod';

/**
 * The ONLY place the host server reads environment variables.
 * Everything else receives a validated object, so a typo in .env fails at start-up with a clear message.
 */
const EnvSchema = z.object({
  HOST_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  /** Where live games are kept. `memory` is lost on restart; `redis` survives it. */
  GAME_STORE: z.enum(['memory', 'redis']).default('memory'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  /** `true` only when a reverse proxy you control sets x-forwarded-for. Otherwise visitors could fake their IP. */
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /** Extra browser origins allowed to open a live connection, comma separated. Same-host pages are always allowed. */
  ALLOWED_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
});

export type HostEnv = z.infer<typeof EnvSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): HostEnv {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  return result.data;
}
