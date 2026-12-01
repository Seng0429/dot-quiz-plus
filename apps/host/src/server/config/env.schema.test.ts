/** @jest-environment node */
import { loadEnv } from './env.schema';

describe('loadEnv', () => {
  it('uses safe defaults when nothing is set', () => {
    expect(loadEnv({})).toEqual({ HOST_PORT: 3001, GAME_STORE: 'memory', REDIS_URL: 'redis://localhost:6379', TRUST_PROXY: false, ALLOWED_ORIGINS: [] });
  });

  it('reads the port from the environment as a number', () => {
    expect(loadEnv({ HOST_PORT: '4100' }).HOST_PORT).toBe(4100);
  });

  it('chooses where games are kept', () => {
    expect(loadEnv({ GAME_STORE: 'redis', REDIS_URL: 'redis://cache:6380' })).toMatchObject({ GAME_STORE: 'redis', REDIS_URL: 'redis://cache:6380' });
    expect(() => loadEnv({ GAME_STORE: 'mongo' })).toThrow(/Invalid environment: GAME_STORE/);
  });

  it('fails fast with a readable message when the value is wrong', () => {
    expect(() => loadEnv({ HOST_PORT: 'abc' })).toThrow(/Invalid environment: HOST_PORT/);
    expect(() => loadEnv({ HOST_PORT: '99999' })).toThrow(/Invalid environment: HOST_PORT/);
  });

  it('reads proxy trust and extra origins', () => {
    expect(loadEnv({ TRUST_PROXY: 'true', ALLOWED_ORIGINS: 'https://a.example, https://b.example,' })).toMatchObject({
      TRUST_PROXY: true,
      ALLOWED_ORIGINS: ['https://a.example', 'https://b.example'],
    });
    expect(() => loadEnv({ TRUST_PROXY: 'yes' })).toThrow(/Invalid environment: TRUST_PROXY/);
  });
});
