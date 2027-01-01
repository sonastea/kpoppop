import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';

/** Who can use an endpoint, together with `SessionGuard` and `RolesGuard`. */
export const Roles = Reflector.createDecorator<Role[]>();
