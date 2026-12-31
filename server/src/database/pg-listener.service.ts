import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import createPostgresSubscriber from 'pg-listen';

/** What it throws would be an error of the connection, and stop the server. */
const parse = (payload: string) => {
  try {
    return JSON.parse(payload);
  } catch {
    return undefined;
  }
};

@Injectable()
export class pgListenerProvider implements OnModuleInit {
  private readonly logger = new Logger(pgListenerProvider.name);
  public readonly subscriber = createPostgresSubscriber(
    { connectionString: process.env.DATABASE_URL },
    {
      parse,
      // Prisma reconnects as well, so the rest keeps working once the database is back
      retryTimeout: Infinity,
      retryInterval: (attempt) => Math.min(500 * 2 ** attempt, 30_000),
    }
  );

  async onModuleInit() {
    this.subscriber.events.on('reconnect', (attempt) => {
      if (attempt === 1) this.logger.warn('Lost the connection to the database, reconnecting.');
    });
    this.subscriber.events.on('error', (error) => {
      this.logger.error(`Fatal database connection error: ${error.message}`);
      process.exit(1);
    });
    await this.subscriber.connect();
    await this.subscriber.listenTo('new_meme');
    this.subscriber.events.on('connected', () => this.logger.log('Listening again.'));
    this.logger.log(`Subscribe to ${this.subscriber.getSubscribedChannels()}`);
  }

  async onModuleDestroy() {
    this.subscriber.close();
  }
}
