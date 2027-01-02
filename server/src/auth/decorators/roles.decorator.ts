import { Reflector } from '@nestjs/core';
import type { Role } from 'src/database/prisma.service';

/** Who can use an endpoint, together with `SessionGuard` and `RolesGuard`. */
export const Roles = Reflector.createDecorator<Role[]>();
