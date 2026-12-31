import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LimitsService } from 'src/limits/limits.service';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from './app';

const url = process.env.TEST_REDIS_URL;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe.each([
  ['memory', () => new LimitsService()],
  // For example TEST_REDIS_URL=redis://localhost:6379
  ...(url ? [['Redis', () => LimitsService.connect(url)] as const] : []),
])('In %s', (_name, create) => {
  let limits: LimitsService;
  let key: string;
  beforeEach(async () => {
    limits = create();
    key = randomUUID();
    await wait(100); // Until it's connected
  });
  afterEach(() => {
    limits.onModuleDestroy();
    expect((limits as any).memory.size > 0).toBe(_name === 'memory');
  });

  const hit = () => limits.increment(key, 1000, 2, 2000);

  test('Blocks what goes over the limit, for as long as the block lasts', async () => {
    expect(await hit()).toEqual({
      totalHits: 1,
      timeToExpire: 1,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
    expect((await hit()).isBlocked).toBe(false);
    expect(await hit()).toMatchObject({ isBlocked: true, timeToBlockExpire: 2 });
    await wait(1200);
    // Doesn't make it longer
    expect(await hit()).toMatchObject({ isBlocked: true, timeToBlockExpire: 1 });
    await wait(900);
    expect(await hit()).toMatchObject({ isBlocked: false, totalHits: 1 });
  });

  test('Starts over after a reset', async () => {
    for (let i = 0; i < 3; i++) await hit();
    await limits.reset(key);
    expect((await hit()).totalHits).toBe(1);
  });

  test('Counts everything when it is all at once', async () => {
    const hits = await Promise.all(Array.from({ length: 50 }, hit));
    expect(hits.filter(({ isBlocked }) => !isBlocked)).toHaveLength(2);
  });
});

test.runIf(url)('Processes share what they count', async () => {
  const processes = [LimitsService.connect(url), LimitsService.connect(url)];
  await wait(100);
  const key = randomUUID();
  const hits = [];
  for (const limits of processes) hits.push((await limits.increment(key, 1000, 5, 1000)).totalHits);
  processes.forEach((limits) => limits.onModuleDestroy());
  expect(hits).toEqual([1, 2]);
});

test('Keeps counting without Redis, and only reports it once', async () => {
  const report = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  const limits = LimitsService.connect('redis://127.0.0.1:1');
  const start = Date.now();
  const hits = [];
  for (let i = 0; i < 3; i++) {
    hits.push((await limits.increment('key', 5000, 2, 5000)).isBlocked);
    await wait(100);
  }
  await limits.reset('key');
  expect((await limits.increment('key', 5000, 2, 5000)).totalHits).toBe(1);
  limits.onModuleDestroy();

  expect(hits).toEqual([false, false, true]);
  expect(report).toHaveBeenCalledOnce();
  expect(Date.now() - start).toBeLessThan(1000);
});

test('Logging in with Discord is limited', async () => {
  const app = await createApp({ limit: 2 });
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    statuses.push((await app.send('get', '/auth/discord/redirect')).status);
  }
  await app.close();
  expect(statuses[1]).not.toBe(429);
  expect(statuses[2]).toBe(429);
}, 30_000);
