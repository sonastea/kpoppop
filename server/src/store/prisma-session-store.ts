import { PrismaSessionStore } from '@quixo3/prisma-session-store';
import { PrismaService } from 'src/database/prisma.service';

export const createSessionStore = (prisma: PrismaService) =>
  new PrismaSessionStore(prisma, {
    checkPeriod: 2 * 60 * 1000, //ms
    dbRecordIdIsSessionId: true,
    dbRecordIdFunction: undefined,
    enableConcurrentSetInvocationsForSameSessionID: true,
    enableConcurrentTouchInvocationsForSameSessionID: true,
  });
