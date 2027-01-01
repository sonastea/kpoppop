import {
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { LogInGuard } from './log-in.guard';

@Injectable()
export class DiscordGuard extends LogInGuard('discord') {
  handleRequest(error: any, user: any, info: any, context: ExecutionContext, status?: any) {
    if (['server_error', 'temporarily_unavailable'].includes(error?.code))
      throw new ServiceUnavailableException();
    // The code in the link was used before, or the link has an error of Discord in it. Others, like
    // a wrong secret, are ours to fix.
    if (error?.code === 'invalid_grant' || error?.name === 'AuthorizationError')
      throw new UnauthorizedException();
    return super.handleRequest(error, user, info, context, status);
  }
}
