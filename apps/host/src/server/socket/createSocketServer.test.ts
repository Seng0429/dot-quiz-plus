/** @jest-environment node */
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import type { Server } from 'socket.io';
import { createSocketServer } from './createSocketServer';

describe('createSocketServer', () => {
  let httpServer: HttpServer;
  let io: Server;
  let client: Socket;

  beforeEach(async () => {
    httpServer = createServer();
    io = createSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address() as AddressInfo;
    client = connect(`http://localhost:${port}`, { transports: ['websocket'] });
    await new Promise<void>((resolve) => client.on('connect', resolve));
  });

  afterEach(async () => {
    client.close();
    await io.close();
  });

  it('answers a ping with ok and the server time', async () => {
    const reply = await client.timeout(2000).emitWithAck('ping');

    expect(reply.ok).toBe(true);
    expect(typeof reply.time).toBe('number');
  });
});
