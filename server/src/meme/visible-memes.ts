import { Prisma } from '@prisma/client';

/** The posts that everybody can see. */
export const visibleMemes = { active: true, flagged: false } satisfies Prisma.MemeWhereInput;
