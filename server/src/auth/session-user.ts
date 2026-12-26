import { orThrow, UserFilter } from 'src/database/models';
import { PrismaService } from 'src/database/prisma.service';

export type SessionUser = { id?: number; discordId?: string };

/** Finds the user of a session, or nobody when logged out. */
export const whereSessionUser =
  ({ id, discordId }: SessionUser = {}): UserFilter =>
  (user) => {
    if (id) return user.id.eq(id);
    if (discordId) return user.discord.some({ discordId });
    return user.id.eq(-1);
  };

/** There is none yet for somebody who is still registering with Discord. */
export const findSessionUserId = async (
  prisma: PrismaService,
  sessionUser: SessionUser
): Promise<number> => {
  if (sessionUser.id) return sessionUser.id;
  const user = await prisma.orm.User.where(whereSessionUser(sessionUser)).select('id').first();
  return orThrow(user).id;
};
