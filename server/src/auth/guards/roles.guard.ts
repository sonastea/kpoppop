import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Roles } from '../decorators/roles.decorator';

/** Has to come after `SessionGuard`, which finds out who it is. Nobody gets in without that. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.get(Roles, context.getHandler());
    const { account } = context.switchToHttp().getRequest<Request>();
    if (account && roles?.includes(account.role)) return true;
    throw new ForbiddenException({
      status: 403,
      error: 'You do not have the required privileges to complete this request.',
    });
  }
}
