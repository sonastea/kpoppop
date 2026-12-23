import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';
import { BANNED_MESSAGE } from '../guards/session.guard';
import { Prisma } from '@prisma/client';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly authService: AuthService) {
    super();
  }

  async validate(username: string, password: string): Promise<Prisma.UserWhereInput> {
    const user = await this.authService.validateLoginInfo(username, password);

    if (!user) {
      throw new UnauthorizedException();
    }
    if (user.status === 'BANNED') throw new ForbiddenException(BANNED_MESSAGE);

    return user;
  }
}
