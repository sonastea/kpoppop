import { ArgumentsHost, Catch, ExceptionFilter, UnauthorizedException } from '@nestjs/common';
import { Response } from 'express';
import { siteUrl } from '../site-url';

/** Discord sends people here, who would only see JSON after they cancel. */
@Catch(UnauthorizedException)
export class DiscordDeniedFilter implements ExceptionFilter {
  catch(_exception: UnauthorizedException, host: ArgumentsHost) {
    host.switchToHttp().getResponse<Response>().redirect(`${siteUrl()}/login`);
  }
}
