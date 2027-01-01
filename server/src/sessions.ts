import { NestExpressApplication } from '@nestjs/platform-express';
import { days } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import { CookieOptions } from 'express';
import expressSession from 'express-session';
import passport from 'passport';
import { env, isProduction } from './env';
import { PrismaSessionStore } from './store/prisma-session-store';

/** Has to be the same for removing the cookie. */
export const sessionCookie = (): CookieOptions => ({
  httpOnly: true,
  secure: true,
  domain: isProduction() ? '.kpoppop.com' : undefined,
  sameSite: isProduction() ? 'lax' : 'none',
});

export const configureSessions = (app: NestExpressApplication) => {
  app.use(cookieParser());
  app.use(passport.initialize());
  app.use(
    expressSession({
      cookie: { ...sessionCookie(), maxAge: days(7) },
      resave: false,
      saveUninitialized: false,
      secret: env('SESSION_SECRET_KEY'),
      store: app.get(PrismaSessionStore),
    })
  );
};
