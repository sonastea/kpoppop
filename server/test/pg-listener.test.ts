import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AddressInfo, connect, createServer, Socket } from 'net';
import { Client } from 'pg';
import { pgListenerProvider } from 'src/database/pg-listener.service';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// For example TEST_DATABASE_URL=postgres://postgres:password@localhost:5432/postgres
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('Listening to Postgres', () => {
  let listener: pgListenerProvider;
  let client: Client;
  let name: string;
  const heard: unknown[] = [];

  beforeEach(async () => {
    for (const level of ['log', 'warn', 'error'] as const)
      vi.spyOn(Logger.prototype, level).mockImplementation(() => {});
    // To only end its own connections
    name = `test-${randomUUID()}`;
    const own = new URL(url);
    own.searchParams.set('application_name', name);
    vi.stubEnv('DATABASE_URL', `${own}`);
    heard.length = 0;
    client = new Client({ connectionString: url });
    await client.connect();
    listener = new pgListenerProvider();
    await listener.onModuleInit();
    listener.subscriber.notifications.on('new_meme', (meme) => heard.push(meme));
  });
  afterEach(async () => {
    await listener.onModuleDestroy();
    await client.end();
  });

  const notify = (payload: string) => client.query("SELECT pg_notify('new_meme', $1)", [payload]);
  /** As if the database restarted. Resolves to how many connections that ended. */
  const disconnect = async () => {
    const { rowCount } = await client.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
       WHERE application_name = $1`,
      [name]
    );
    return rowCount;
  };

  test('Keeps hearing about memes, however often the connection ends', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);
    for (let id = 1; id <= 3; id++) {
      await notify(JSON.stringify({ id }));
      await vi.waitFor(() => expect(heard.at(-1)).toEqual({ id }), 3000);
      await vi.waitFor(async () => expect(await disconnect()).toBe(1), 3000);
      await vi.waitFor(
        async () => {
          await notify(JSON.stringify({ id: `after ${id}` }));
          expect(heard).toContainEqual({ id: `after ${id}` });
        },
        { timeout: 10_000, interval: 200 }
      );
    }
    expect(exit).not.toHaveBeenCalled();
  }, 40_000);

  test.each(['text', '{"id":', '\u{1F36D}'])('Survives hearing %j', async (payload) => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);
    await notify(payload);
    await notify('{"id":1}');
    await vi.waitFor(() => expect(heard).toContainEqual({ id: 1 }), 3000);
    expect(exit).not.toHaveBeenCalled();
  });

  test('Hears again after the database was gone for longer than a moment', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);
    const target = new URL(url);
    const sockets = new Set<Socket>();
    const proxy = createServer((socket) => {
      const upstream = connect(+target.port, target.hostname);
      sockets.add(socket);
      socket.pipe(upstream).pipe(socket);
      for (const end of [socket, upstream]) end.on('error', () => {});
      socket.on('close', () => upstream.destroy());
      upstream.on('close', () => socket.destroy());
    });
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
    const { port } = proxy.address() as AddressInfo;
    const proxied = Object.assign(new URL(url), { hostname: '127.0.0.1', port: `${port}` });
    vi.stubEnv('DATABASE_URL', proxied.href);
    const distant = new pgListenerProvider();
    await distant.onModuleInit();
    distant.subscriber.notifications.on('new_meme', (meme) => heard.push({ distant: meme }));
    let attempts = 0;
    distant.subscriber.events.on('reconnect', () => attempts++);

    proxy.close();
    sockets.forEach((socket) => socket.destroy());
    await new Promise((resolve) => setTimeout(resolve, 4500));
    // Not all the time either
    expect(attempts).toBeGreaterThan(1);
    expect(attempts).toBeLessThan(8);
    await new Promise<void>((resolve) => proxy.listen(port, '127.0.0.1', resolve));
    await vi.waitFor(
      async () => {
        await notify('{"id":1}');
        expect(heard).toContainEqual({ distant: { id: 1 } });
      },
      { timeout: 8000, interval: 200 }
    );
    expect(exit).not.toHaveBeenCalled();
    await distant.onModuleDestroy();
    proxy.close();
  }, 30_000);
});
