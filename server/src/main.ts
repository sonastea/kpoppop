// Has to come first, other imports use these variables
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import * as firebase from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { configureHttp } from './http';
import { MyLogger } from './logger/my-logger.service';
import { configureSessions } from './sessions';

(BigInt.prototype as any).toJSON = function () {
  return Number(this);
};

async function whatMode(logger: MyLogger) {
  logger.log(`Running in ${process.env.NODE_ENV} mode on port ${process.env.PORT}`);
}

const httpsOptions = {
  key: fs.readFileSync(path.resolve('./secrets/key.pem')),
  cert: fs.readFileSync(path.resolve('./secrets/cert.pem')),
};

async function configureApp(options: {
  cors: { origin: boolean | (string | RegExp)[]; credentials: boolean };
}) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    cors: options.cors,
    httpsOptions: httpsOptions,
    bufferLogs: true,
  });

  const logger = app.get(MyLogger);

  app.setGlobalPrefix('api', { exclude: ['/'] });
  app.useLogger(logger);
  configureHttp(app);
  app.use(compression());
  configureSessions(app);
  app.enableShutdownHooks();

  return app;
}

async function bootstrap() {
  // Firebase Initialization
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const serviceAccount = require('../firebaseCredentials.json');
  firebase.initializeApp({
    credential: firebase.cert(serviceAccount),
    storageBucket: `gs://${process.env.STORAGE_BUCKET}/`,
  });

  if (process.env.NODE_ENV === 'production') {
    const app = await configureApp({
      cors: {
        origin: ['https://kpoppop.com', /\.kpoppop\.com$/],
        credentials: true,
      },
    });

    await app.listen(process.env.PORT, () => whatMode(app.get(MyLogger)));
  } else {
    const app = await configureApp({
      cors: {
        origin: true,
        credentials: true,
      },
    });

    await app.listen(process.env.PORT, () => whatMode(app.get(MyLogger)));
  }
}
bootstrap();
