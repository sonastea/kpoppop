import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from 'src/database/prisma.service';
import { whereSessionUser } from '../session-user';

export const BANNED_MESSAGE = 'Your account has been banned.';

/** Lets in who is logged in, and remembers who that is so that nothing else has to look them up. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const sessionUser = request.session.passport?.user;
    if (!sessionUser) return false;

    // Checked on every request, so a ban also ends existing sessions.
    // There is no user yet while registering with Discord.
    const user = await this.prisma.user.findFirst({
      where: whereSessionUser(sessionUser),
      select: { id: true, role: true, status: true },
    });
    if (user?.status === 'BANNED') throw new ForbiddenException(BANNED_MESSAGE);
    // Their account was deleted, or taken over by the owner of its email
    if (sessionUser.id && !user) return false;

    if (user) request.account = { id: user.id, role: user.role };
    return true;
  }
}
