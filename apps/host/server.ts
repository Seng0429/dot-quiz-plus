/**
 * Custom Node server for the host app.
 *
 * Why not plain `next dev`? A live game needs long-lived Socket.IO connections, and Next.js route
 * handlers are request/response only. So one Node process runs three things together:
 *   1. the Next.js app (pages and /api routes),
 *   2. the Socket.IO server (the live game),
 *   3. the game store: memory, or Redis when GAME_STORE=redis.
 *
 * This file only wires things together. Rules and logic live in src/server/.
 */
import { createServer } from 'node:http';
import next from 'next';
import { loadEnv } from './src/server/config/env.schema';
import { createRepository } from './src/server/repositories/createRepository';
import { createGameService, createSocketServer } from './src/server/socket/createSocketServer';

async function main() {
  const env = loadEnv();
  const dev = process.env.NODE_ENV !== 'production';

  const httpServer = createServer();
  // Passing httpServer lets Next attach its dev hot-reload websocket next to Socket.IO.
  const app = next({ dev, port: env.HOST_PORT, httpServer });
  const handle = app.getRequestHandler();
  await app.prepare();

  httpServer.on('request', (req, res) => {
    void handle(req, res);
  });

  const store = createRepository(env);
  createSocketServer(httpServer, createGameService(store.repo), { trustProxy: env.TRUST_PROXY, allowedOrigins: env.ALLOWED_ORIGINS });
  const shutdown = () => void store.close().finally(() => process.exit(0));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  // 0.0.0.0 so phones on the same Wi-Fi can reach it.
  httpServer.listen(env.HOST_PORT, '0.0.0.0', () => {
    console.log(`[host] ready on http://localhost:${env.HOST_PORT} (${dev ? 'development' : 'production'}), games kept in ${store.description}`);
  });
}

main().catch((error) => {
  console.error('[host] failed to start', error);
  process.exit(1);
});
