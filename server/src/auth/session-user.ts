import { ForbiddenException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

export type SessionUser = { id?: number; discordId?: string };

/**
 * Finds the user of a session, or nobody when logged out. Sessions with an `id` started with a
 * password, and end when the account doesn't have one anymore, see `linkUserToDiscord`.
 */
export const whereSessionUser = (user?: SessionUser): Prisma.UserWhereInput => {
  if (user?.id) return { id: user.id, password: { not: null } };
  if (user?.discordId) return { discord: { discordId: user.discordId } };
  // Prisma ignores undefined, which would match everyone
  return { id: -1 };
};

/** For what needs an account, which there isn't yet while registering with Discord. */
export const sessionUserId = async (prisma: PrismaClient, user: SessionUser): Promise<number> => {
  const found = await prisma.user.findFirst({
    where: whereSessionUser(user),
    select: { id: true },
  });
  if (!found) throw new ForbiddenException('Finish creating your account first.');
  return found.id;
};
