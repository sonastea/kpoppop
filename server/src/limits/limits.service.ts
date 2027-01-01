import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { Redis } from 'ioredis';
import { messageOf } from 'src/errors';

type Hits = Awaited<ReturnType<ThrottlerStorage['increment']>>;

// Going over the limit starts the time of the block. What comes during it doesn't make it longer.
const INCREMENT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
elseif hits == tonumber(ARGV[2]) + 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[3])
end
return {hits, redis.call('PTTL', KEYS[1])}`;

const SWEEP_INTERVAL = 60 * 1000;
/** How long to leave Redis alone after it failed, so that not everybody waits for it. */
const RETRY_AFTER = 5000;

/**
 * Counts how often something happens. In Redis, because every process of the server has to know,
 * or in memory for as long as Redis can't be reached.
 */
@Injectable()
export class LimitsService implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(LimitsService.name);
  private readonly memory = new Map<string, { hits: number; expiresAt: number }>();
  private sweptAt = Date.now();
  private isFailing = false;
  private retryAt = 0;

  constructor(private readonly redis?: Redis) {
    // Also emitted for every attempt to reconnect
    redis?.on('error', (error) => this.onFailure(error));
    redis?.on('ready', () => {
      this.retryAt = 0;
    });
  }

  static connect(url: string) {
    return new LimitsService(
      new Redis(url, {
        connectionName: 'limits',
        // Nobody should have to wait for Redis when it's down
        enableOfflineQueue: false,
        commandTimeout: 500,
        maxRetriesPerRequest: 0,
      })
    );
  }

  async increment(key: string, ttl: number, limit: number, blockDuration: number): Promise<Hits> {
    const [hits, expiresIn] =
      (await this.tryRedis(
        (redis) =>
          redis.eval(INCREMENT, 1, `limits:${key}`, ttl, limit, blockDuration) as Promise<
            [number, number]
          >
      )) ?? this.incrementMemory(key, ttl, limit, blockDuration);

    const isBlocked = hits > limit;
    const seconds = Math.ceil(expiresIn / 1000);
    return {
      totalHits: hits,
      timeToExpire: seconds,
      isBlocked,
      timeToBlockExpire: isBlocked ? seconds : 0,
    };
  }

  /** Whether nobody else did this yet, for what every process hears about but one has to do. */
  async claim(key: string, ttl: number): Promise<boolean> {
    return (await this.increment(key, ttl, Number.MAX_SAFE_INTEGER, ttl)).totalHits === 1;
  }

  async reset(key: string) {
    this.memory.delete(key);
    // Also while it's left alone, or somebody who logged in would still be locked out after that
    await this.tryRedis((redis) => redis.del(`limits:${key}`), true);
  }

  onModuleDestroy() {
    this.redis?.disconnect();
  }

  private async tryRedis<T>(
    command: (redis: Redis) => Promise<T>,
    isUrgent = false
  ): Promise<T | undefined> {
    if (!this.redis || (Date.now() < this.retryAt && !isUrgent)) return undefined;
    // One finds out if it works again, instead of everybody at once
    if (this.isFailing) this.retryAt = Date.now() + RETRY_AFTER;
    try {
      const result = await command(this.redis);
      if (this.isFailing) this.logger.log('Redis is back.');
      this.isFailing = false;
      this.retryAt = 0;
      return result;
    } catch (error) {
      this.onFailure(error);
      return undefined;
    }
  }

  private onFailure(error: unknown) {
    if (!this.isFailing) this.logger.error(`Counting in memory without Redis: ${messageOf(error)}`);
    this.isFailing = true;
    this.retryAt = Date.now() + RETRY_AFTER;
  }

  private incrementMemory(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number
  ): [number, number] {
    const now = Date.now();
    if (now - this.sweptAt > SWEEP_INTERVAL) {
      this.sweptAt = now;
      this.memory.forEach(({ expiresAt }, key) => expiresAt <= now && this.memory.delete(key));
    }

    let entry = this.memory.get(key);
    if (!entry || entry.expiresAt <= now) entry = { hits: 0, expiresAt: now + ttl };
    entry.hits++;
    if (entry.hits === limit + 1) entry.expiresAt = now + blockDuration;
    this.memory.set(key, entry);
    return [entry.hits, entry.expiresAt - now];
  }
}
