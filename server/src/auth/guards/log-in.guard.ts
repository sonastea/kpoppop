import { ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/** Starts a session for who this strategy finds. */
export const LogInGuard = (strategy: string) =>
  class extends AuthGuard(strategy) {
    async canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest();
      try {
        await super.canActivate(context);
        await super.logIn(request);
        return true;
      } catch (error) {
        // Or express-session saves it with the response. They would be logged in after an error, or
        // get back the cookie of a session that ended in the meantime.
        delete request.session;
        throw error;
      }
    }
  };
