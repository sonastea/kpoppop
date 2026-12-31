import { PrismaSessionStore } from '@quixo3/prisma-session-store';
import { PrismaService } from 'src/database/prisma.service';

export const createSessionStore = (prisma: PrismaService) => {
  const store = new PrismaSessionStore(prisma, {
    checkPeriod: 2 * 60 * 1000, //ms
    dbRecordIdIsSessionId: true,
    dbRecordIdFunction: undefined,
    enableConcurrentSetInvocationsForSameSessionID: true,
    enableConcurrentTouchInvocationsForSameSessionID: true,
  });

  // This also saves sessions that were deleted since they were loaded. The chat server lets in every
  // session that is there, so it can't stay when the account doesn't have a password anymore.
  const { set } = store;
  const saveValid: typeof set = async (sid, session, callback) => {
    try {
      await new Promise<void>((resolve, reject) =>
        set(sid, session, (error) => (error ? reject(error) : resolve()))
      );
      const id = (session as any).passport?.user?.id;
      if (id && !(await prisma.user.count({ where: { id, password: { not: null } } })))
        await prisma.session.deleteMany({ where: { sid } });
      callback?.();
    } catch (error) {
      callback?.(error);
    }
  };
  return Object.assign(store, { set: saveValid });
};
