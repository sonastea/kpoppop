import { Prisma } from '@prisma/client';

/** Finds the user of a session, or nobody when logged out. */
export const whereSessionUser = (user?: {
  id?: number;
  discordId?: string;
}): Prisma.UserWhereInput => {
  if (user?.id) return { id: user.id };
  if (user?.discordId) return { discord: { discordId: user.discordId } };
  // Prisma ignores undefined, which would match everyone
  return { id: -1 };
};
