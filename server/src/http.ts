import { NestExpressApplication } from '@nestjs/platform-express';
import { NextFunction, Request, Response } from 'express';

/** What every response needs, no matter who asks for it. */
export const configureHttp = (app: NestExpressApplication) => {
  // Requests come from Cloudflare, through cloudflared on the same server. Cloudflare adds the
  // address of the visitor to the end of X-Forwarded-For, whatever comes before could be made up.
  // Without this, everybody has the address of cloudflared and shares the same rate limits.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set({
      // Most responses depend on who is logged in. Endpoints can set their own.
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });
};
