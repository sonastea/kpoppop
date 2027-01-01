import { Logger } from '@nestjs/common';
import { AddressInfo, createServer, Socket } from 'net';
import * as fc from 'fast-check';
import { InboxesService } from 'src/inboxes/inboxes.service';
import { LimitsService } from 'src/limits/limits.service';
import { expect, test, vi } from 'vitest';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A Redis that lets us connect, and then does this to every command that counts something. */
const createRedis = async (misbehave: (socket: Socket) => void) => {
  const misbehaved = vi.fn();
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.on('data', (data) => {
      const commands = `${data}`.toLowerCase();
      if (/\r\n(eval|del)\r\n/.test(commands)) {
        misbehaved();
        return misbehave(socket);
      }
      for (const [, command] of commands.matchAll(/\r\n(hello|info|client)\r\n/g))
        socket.write(
          {
            hello: '%2\r\n$6\r\nserver\r\n$5\r\nredis\r\n$5\r\nproto\r\n:3\r\n',
            info: '$9\r\nloading:0\r\n',
            client: '+OK\r\n',
          }[command]
        );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    misbehaved,
    url: `redis://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => {
      sockets.forEach((socket) => socket.destroy());
      server.close();
    },
  };
};

const PROBLEMS: Record<string, (socket: Socket) => void> = {
  'never responds': () => {},
  'is out of memory': (socket) => socket.write('-OOM command not allowed\r\n'),
  'is read only': (socket) => socket.write("-READONLY You can't write against a replica.\r\n"),
  'closes the connection': (socket) => socket.destroy(),
  'sends nonsense': (socket) => socket.write('HTTP/1.1 400 Bad Request\r\n\r\n'),
};

test.each(Object.entries(PROBLEMS))('Keeps counting when Redis %s', async (_, misbehave) => {
  const report = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  const redis = await createRedis(misbehave);
  const limits = LimitsService.connect(redis.url);
  await wait(200);

  const start = Date.now();
  const blocked = [];
  for (let i = 0; i < 20; i++)
    blocked.push((await limits.increment('key', 60_000, 5, 60_000)).isBlocked);
  const elapsed = Date.now() - start;
  limits.onModuleDestroy();
  redis.close();

  expect(redis.misbehaved).toHaveBeenCalled();
  expect(blocked).toEqual([...Array(5).fill(false), ...Array(15).fill(true)]);
  // Not every request has to find out for itself
  expect(elapsed).toBeLessThan(2000);
  expect(report.mock.calls.length).toBeGreaterThan(0);
  expect(report.mock.calls.length).toBeLessThanOrEqual(2);
});

test.each(Object.entries(PROBLEMS))(
  'Does not wait for inboxes when Redis %s',
  async (_, misbehave) => {
    const report = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const redis = await createRedis(misbehave);
    const inboxes = InboxesService.connect(redis.url);
    await wait(200);

    const start = Date.now();
    await inboxes.forget([1, 2]);
    const elapsed = Date.now() - start;
    inboxes.onModuleDestroy();
    redis.close();

    expect(redis.misbehaved).toHaveBeenCalled();
    expect(elapsed).toBeLessThan(1000);
    expect(report).toHaveBeenCalledOnce();
  }
);

test('Asks Redis once whether it works again, but always resets', async () => {
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  const redis = await createRedis((socket) => socket.write('-OOM command not allowed\r\n'));
  const limits = LimitsService.connect(redis.url);
  await wait(200);
  await limits.increment('key', 60_000, 5, 60_000);

  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
  redis.misbehaved.mockClear();
  await Promise.all(Array.from({ length: 10 }, () => limits.increment('key', 60_000, 5, 60_000)));
  expect(redis.misbehaved).toHaveBeenCalledOnce();
  // It could work by now, and then they would still be locked out after logging in
  await limits.reset('key');
  expect(redis.misbehaved).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
  limits.onModuleDestroy();
  redis.close();
});

test('Counts in Redis again once that works, and reports it when it fails again', async () => {
  const report = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
  let isBroken = true;
  const redis = await createRedis((socket) =>
    socket.write(isBroken ? '-OOM command not allowed\r\n' : '*2\r\n:42\r\n:60000\r\n')
  );
  const limits = LimitsService.connect(redis.url);
  await wait(200);
  const hit = async () => (await limits.increment('key', 600_000, 5, 600_000)).totalHits;
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    expect(await hit()).toBe(1);
    isBroken = false;
    expect(await hit()).toBe(2);
    vi.setSystemTime(Date.now() + 10_000);
    expect(await hit()).toBe(42);
    expect(await hit()).toBe(42);
    expect(report).toHaveBeenCalledTimes(1);
    isBroken = true;
    expect(await hit()).toBe(3);
    expect(report).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
    limits.onModuleDestroy();
    redis.close();
  }
});

test('In memory, forgets what expired, and only that', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const limits = new LimitsService();
    await limits.increment('long', 120_000, 5, 1000);
    for (let i = 0; i < 100; i++) await limits.increment(`${i}`, 1000, 5, 1000);
    vi.setSystemTime(Date.now() + 61_000);
    expect((await limits.increment('long', 120_000, 5, 1000)).totalHits).toBe(2);
    expect((limits as any).memory.size).toBe(1);
  } finally {
    vi.useRealTimers();
  }
});

test('In memory, counts like a list of when everything happened', async () => {
  const action = fc.record({
    key: fc.constantFrom('a', 'b', '__proto__'),
    // Mostly quick, sometimes after everything expired
    after: fc.oneof(
      { weight: 6, arbitrary: fc.integer({ min: 0, max: 200 }) },
      fc.integer({ min: 800, max: 4000 }),
      fc.constant(70_000)
    ),
    isReset: fc.integer({ max: 9, min: 0 }).map((value) => value === 0),
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    await fc.assert(
      fc.asyncProperty(
        fc.array(action, { minLength: 20, maxLength: 60, size: 'max' }),
        fc.integer({ min: 1, max: 4 }),
        async (actions, limit) => {
          const limits = new LimitsService();
          const seen = new Map<string, { hits: number; until: number }>();
          for (const { key, after, isReset } of actions) {
            vi.setSystemTime(Date.now() + after);
            if (isReset) {
              await limits.reset(key);
              seen.delete(key);
              continue;
            }
            const now = Date.now();
            let entry = seen.get(key);
            if (!entry || entry.until <= now) entry = { hits: 0, until: now + 1000 };
            entry.hits++;
            if (entry.hits === limit + 1) entry.until = now + 3000;
            seen.set(key, entry);

            expect(await limits.increment(key, 1000, limit, 3000)).toMatchObject({
              totalHits: entry.hits,
              isBlocked: entry.hits > limit,
              timeToExpire: Math.ceil((entry.until - now) / 1000),
            });
          }
        }
      )
    );
  } finally {
    vi.useRealTimers();
  }
});
