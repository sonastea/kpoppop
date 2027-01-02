import { and, type ModelAccessor } from '@prisma/orm-postgres/orm-client';
import type { Role } from '../database/prisma.service';
import type { Contract } from '../prisma/contract.d';

/** What a session knows, which is how somebody logged in. */
export type SessionUser = { id?: number; discordId?: string };

/** Whose session it is. */
export type Account = { id: number; role: Role };

/** The id of no user. */
export const NOBODY = -1;

/**
 * Finds the user of a session, or nobody when logged out. Sessions with an `id` started with a
 * password, and end when the account doesn't have one anymore, see `linkUserToDiscord`.
 */
export const whereSessionUser =
  (session?: SessionUser) => (user: ModelAccessor<Contract, 'User', 'kpoppop'>) => {
    if (session?.id) return and(user.id.eq(session.id), user.password.isNotNull());
    const { discordId } = session ?? {};
    if (discordId) return user.discord.some({ discordId });
    return user.id.eq(NOBODY);
  };
