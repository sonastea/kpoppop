// Has to come first, other imports use these variables
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import * as firebase from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { env } from './env';
import { configureHttp } from './http';
import { MyLogger } from './logger/my-logger.service';
import { configureSessions } from './sessions';

(BigInt.prototype as any).toJSON = function () {
  return Number(this);
};

const httpsOptions = {
  key: fs.readFileSync(path.resolve('./secrets/key.pem')),
  cert: fs.readFileSync(path.resolve('./secrets/cert.pem')),
};

async function bootstrap() {
  // Firebase Initialization
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const serviceAccount = require('../firebaseCredentials.json');
  firebase.initializeApp({
    credential: firebase.cert(serviceAccount),
    storageBucket: `gs://${process.env.STORAGE_BUCKET}/`,
  });

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    httpsOptions,
    bufferLogs: true,
  });
  const logger = app.get(MyLogger);
  app.useLogger(logger);
  app.setGlobalPrefix('api', { exclude: ['/'] });
  configureHttp(app);
  app.use(compression());
  configureSessions(app);
  app.enableShutdownHooks();

  const port = env('PORT');
  await app.listen(port);
  logger.log(`Running in ${process.env.NODE_ENV} mode on port ${port}`);
}
bootstrap();
