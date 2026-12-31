import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import expressSession, { CookieOptions } from 'express-session';
import passport from 'passport';
import { PrismaService } from './database/prisma.service';
import { createSessionStore } from './store/prisma-session-store';

const cookie = (): CookieOptions => ({
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  httpOnly: true,
  secure: true,
  domain: process.env.NODE_ENV === 'production' ? '.kpoppop.com' : null,
  sameSite: process.env.NODE_ENV === 'production' ? 'lax' : 'none',
});

export const configureSessions = (app: NestExpressApplication) => {
  app.use(cookieParser());
  app.use(passport.initialize());
  app.use(
    expressSession({
      cookie: cookie(),
      resave: false,
      saveUninitialized: false,
      secret: process.env.SESSION_SECRET_KEY,
      store: createSessionStore(app.get(PrismaService)),
    })
  );
};
