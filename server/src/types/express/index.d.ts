import { Account, SessionUser } from 'src/auth/session-user';

declare global {
  namespace Express {
    interface Request {
      /** Set by `SessionGuard`. Not there while somebody is still registering with Discord. */
      account?: Account;
    }
  }
}

declare module 'express-session' {
  interface SessionData {
    /** Not there when logged out. */
    passport?: { user?: SessionUser };
  }
}
