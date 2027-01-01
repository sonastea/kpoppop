import { createParamDecorator, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Request } from 'express';
import { NOBODY, SessionUser } from '../session-user';

const requestOf = (context: ExecutionContext) => context.switchToHttp().getRequest<Request>();

/** Who is logged in, for what needs an account. Needs `SessionGuard`, which looks them up. */
export const UserId = createParamDecorator((_data: unknown, context: ExecutionContext): number => {
  const { account } = requestOf(context);
  if (!account) throw new ForbiddenException('Finish creating your account first.');
  return account.id;
});

/** Like `UserId`, but `NOBODY` for who doesn't have an account yet. They don't have anything. */
export const UserIdOrNobody = createParamDecorator(
  (_data: unknown, context: ExecutionContext): number => requestOf(context).account?.id ?? NOBODY
);

/** Who is looking, for what everybody can see. Undefined when logged out. */
export const Visitor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionUser | undefined =>
    requestOf(context).session.passport?.user
);
