import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import { Response } from 'express';
import { siteUrl } from '../site-url';

/** Discord sends people here, who would only see JSON when that didn't work. */
@Catch()
export class DiscordRedirectFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(DiscordRedirectFilter.name);

  catch(error: Error & { code?: string }, host: ArgumentsHost) {
    // Has to stay an error for whatever keeps trying
    if (error instanceof ThrottlerException) return super.catch(error, host);

    // Others are up to the visitor, like when they cancelled
    const isOurs = !(error instanceof HttpException) || error.getStatus() >= 500;
    if (isOurs) this.logger.error(`Unable to log in with Discord: ${error.message || error.code}`);

    const response = host.switchToHttp().getResponse<Response>();
    response.redirect(`${siteUrl()}/login${isOurs ? '?error=discord' : ''}`);
  }
}
