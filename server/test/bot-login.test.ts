import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'discord.js';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import { BotClientModule } from 'src/discord/bot-client.module';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { within } from './outside';

let stop: (() => Promise<unknown>)[] = [];
beforeEach(() => {
  for (const level of ['log', 'error'] as const)
    vi.spyOn(Logger.prototype, level).mockImplementation(() => {});
});
afterEach(async () => {
  for (const close of stop) await within(3000, close());
  stop = [];
});

type Discord = { status?: number; sessionsLeft?: number; onIdentify?: (socket: WebSocket) => void };

/** The API that says where to connect, and the server for that. It can change later. */
const createDiscord = async (state: Discord) => {
  const discord = { ...state, logins: 0 };
  const server = createServer((_req, res) => {
    discord.logins++;
    const { status = 200, sessionsLeft = 1000 } = discord;
    const body = {
      url: `ws://127.0.0.1:${port}`,
      shards: 1,
      session_start_limit: {
        total: 1000,
        remaining: sessionsLeft,
        reset_after: 1000,
        max_concurrency: 1,
      },
    };
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(status === 200 ? body : { message: 'error', code: 0 }));
  });
  const gateway = new WebSocketServer({ server });
  gateway.on('connection', (socket) => {
    socket.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 60_000 } }));
    socket.on('message', (data) => {
      // New, or continuing where it was
      if ([2, 6].includes(JSON.parse(`${data}`).op)) discord.onIdentify?.(socket);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const disconnect = () => gateway.clients.forEach((client) => client.terminate());
  const close = () => {
    disconnect();
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return Object.assign(discord, { url: `http://127.0.0.1:${port}`, close, disconnect });
};

const ready = (socket: WebSocket) => {
  const user = { id: '1', username: 'bot', discriminator: '0' };
  const application = { id: '1', flags: 0 };
  const d = { v: 10, user, guilds: [], session_id: 's', application };
  socket.send(JSON.stringify({ op: 0, s: 1, t: 'READY', d }));
};

const start = async (state: Discord) => {
  const discord = await createDiscord(state);
  const module = await Test.createTestingModule({
    imports: [
      BotClientModule.forRoot({
        token: 'token',
        intents: [],
        rest: { api: discord.url, retries: 0 },
      }),
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  stop.push(() => app.close(), discord.close);
  await within(3000, app.listen(0, '127.0.0.1'));
  return { discord, client: app.get(Client), url: await app.getUrl() };
};

test.each<[string, Discord]>([
  ['works', { onIdentify: ready }],
  ['is down', { status: 503 }],
  ['does not know the token anymore', { status: 401 }],
  ['wants no more logins today', { sessionsLeft: 0 }],
  ['refuses what the bot wants to hear about', { onIdentify: (socket) => socket.close(4014) }],
  ['never says that the bot can start', {}],
])('The site starts when Discord %s', async (_, state) => {
  const { url, discord } = await start(state);
  await vi.waitFor(() => expect(discord.logins).toBeGreaterThan(0));
  // Nothing is there, but it does respond
  expect((await fetch(url)).status).toBe(404);
});

test('The bot comes online once Discord is back', async () => {
  const { setTimeout } = globalThis;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: any, ms: number, ...args: any[]) =>
    setTimeout(run, `${run}`.includes('logIn') ? ms / 100 : ms, ...args)) as any);
  const { discord, client } = await start({ status: 503 });
  await vi.waitFor(() => expect(discord.logins).toBeGreaterThan(2), 3000);

  const online = vi.fn();
  client.on('clientReady', online);
  Object.assign(discord, { status: 200, onIdentify: ready });
  await vi.waitFor(() => expect(online).toHaveBeenCalledOnce(), 5000);
  expect(client.user.username).toBe('bot');
  // Also for what it sends
  expect(client.token).toBe('token');

  const { logins } = discord;
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(discord.logins).toBe(logins);

  // Later problems are up to the library
  const again = vi.fn(ready);
  discord.onIdentify = again;
  discord.disconnect();
  await vi.waitFor(() => expect(again).toHaveBeenCalledOnce(), 5000);
}, 20_000);
