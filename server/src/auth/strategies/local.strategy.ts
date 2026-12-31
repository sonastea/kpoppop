import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { minutes } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { Request } from 'express';
import { Strategy } from 'passport-local';
import { LimitsService } from 'src/limits/limits.service';
import { AuthService } from '../auth.service';
import { CaptchaService } from '../captcha.service';
import { BANNED_MESSAGE } from '../guards/session.guard';

/** How often somebody can be wrong about the password of an account before needing a captcha. */
const FREE_ATTEMPTS = 5;
const ATTEMPTS_TTL = minutes(15);

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly authService: AuthService,
    private readonly captcha: CaptchaService,
    private readonly limits: LimitsService
  ) {
    super({ passReqToCallback: true });
  }

  async validate(
    req: Request,
    username: unknown,
    password: unknown
  ): Promise<Prisma.UserWhereInput> {
    // Postgres can't look for a null character, and nobody has it in their name
    if (typeof username !== 'string' || typeof password !== 'string' || username.includes('\0')) {
      throw new UnauthorizedException();
    }

    // Per account and not per visitor, who could have many addresses. Also counts for usernames
    // that don't exist. Counted before checking the password, or many at once would all be free.
    const key = `login:${createHash('sha256').update(username).digest('hex')}`;
    const { totalHits } = await this.limits.increment(
      key,
      ATTEMPTS_TTL,
      FREE_ATTEMPTS,
      ATTEMPTS_TTL
    );
    if (totalHits > FREE_ATTEMPTS && !(await this.captcha.verify(req.body?.recaptcha))) {
      throw new UnprocessableEntityException({
        captcha: true,
        message: 'Confirm that you’re not a robot.',
      });
    }

    const user = await this.authService.validateLoginInfo(username, password);
    if (!user) {
      // Lets the client show a captcha before the next attempt
      throw new UnauthorizedException({
        captcha: totalHits >= FREE_ATTEMPTS,
        message: 'Unauthorized',
      });
    }
    await this.limits.reset(key);
    if (user.status === 'BANNED') throw new ForbiddenException(BANNED_MESSAGE);

    return user;
  }
}
