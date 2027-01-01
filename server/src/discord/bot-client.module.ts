import { Logger } from '@nestjs/common';
import { seconds } from '@nestjs/throttler';
import { NecordModule } from 'necord';
import { messageOf } from 'src/errors';

const MAX_DELAY = seconds(300);

/**
 * Logs in to Discord next to everything else. Otherwise the site only starts after that, and not at
 * all while Discord is down.
 */
export class BotClientModule extends NecordModule {
  private readonly logger = new Logger(BotClientModule.name);
  private timer?: NodeJS.Timeout;
  private isStopped = false;

  onApplicationBootstrap(): any {
    this.logIn(seconds(5));
  }

  onApplicationShutdown(signal: string): any {
    this.isStopped = true;
    clearTimeout(this.timer);
    // Not waiting for it, because it never ends when it's still logging in
    super.onApplicationShutdown(signal).catch(() => {});
  }

  private async logIn(delay: number) {
    try {
      await super.onApplicationBootstrap();
    } catch (error) {
      if (this.isStopped) return;
      this.logger.error(
        `Unable to log in the bot, trying again in ${delay}ms: ${messageOf(error)}`
      );
      this.timer = setTimeout(() => this.logIn(Math.min(delay * 2, MAX_DELAY)), delay);
    }
  }
}
