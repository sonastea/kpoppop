import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { messageOf } from 'src/errors';

/**
 * The inboxes that the chat server keeps in Redis, for up to 15 minutes. It clears them after a
 * message, but doesn't know about what changes here.
 */
@Injectable()
export class InboxesService implements OnModuleDestroy {
  private readonly logger = new Logger(InboxesService.name);

  constructor(private readonly redis?: Redis) {
    // For every attempt to reconnect, which `LimitsService` already reports. Without this it would
    // be an uncaught one.
    redis?.on('error', () => {});
  }

  static connect(url: string) {
    return new InboxesService(
      new Redis(url, {
        connectionName: 'inboxes',
        // Nobody should have to wait for Redis when it's down
        enableOfflineQueue: false,
        commandTimeout: 500,
        maxRetriesPerRequest: 0,
      })
    );
  }

  /** After the change is saved. When it doesn't work, they're still gone after those 15 minutes. */
  async forget(userIds: number[]) {
    if (!this.redis || !userIds.length) return;
    // Without the lease, an inbox from before the change that is being read right now isn't kept.
    // These are `convosKey` and `convosLeaseKey` of popsocket.
    const keys = userIds.flatMap((id) => [`convos:${id}`, `lease:{convos:${id}}`]);
    try {
      await this.redis.del(...keys);
    } catch (error) {
      this.logger.error(`Unable to clear the inboxes of the chat server: ${messageOf(error)}`);
    }
  }

  onModuleDestroy() {
    this.redis?.disconnect();
  }
}
