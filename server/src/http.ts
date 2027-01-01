import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { NextFunction, Request, Response } from 'express';
import { isProduction } from './env';
import { AbortedUploadFilter } from './filters/aborted-upload.filter';
import { PrismaExceptionFilter } from './filters/prisma-exception.filter';

/** What every response needs, no matter who asks for it. */
export const configureHttp = (app: NestExpressApplication) => {
  // Requests come from Cloudflare, through cloudflared on the same server. Cloudflare adds the
  // address of the visitor to the end of X-Forwarded-For, whatever comes before could be made up.
  // Without this, everybody has the address of cloudflared and shares the same rate limits.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // Before anything that can fail, or the site can't read what went wrong
  app.enableCors({
    origin: isProduction() ? ['https://kpoppop.com', /\.kpoppop\.com$/] : true,
    credentials: true,
  });
  // For parameters with a `schema`
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // The last one that fits handles it
  app.useGlobalFilters(
    new AbortedUploadFilter(app.getHttpAdapter()),
    new PrismaExceptionFilter(app.getHttpAdapter())
  );

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set({
      // Most responses depend on who is logged in. Endpoints can set their own.
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });
};
