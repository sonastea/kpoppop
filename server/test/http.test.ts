import { Controller, Get } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { seconds, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { configureHttp } from 'src/http';
import { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

class TestController {
  get() {}
}
// Decorators only work in src
Get()(
  TestController.prototype,
  'get',
  Object.getOwnPropertyDescriptor(TestController.prototype, 'get')
);
Controller()(TestController);

let app: NestExpressApplication;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot([{ ttl: seconds(60), limit: 2 }])],
    controllers: [TestController],
    providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
  }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureHttp(app);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.set('ip', req.ip);
    next();
  });
  await app.init();
});
afterAll(() => app.close());

const get = (forwardedFor: string) =>
  request(app.getHttpServer()).get('/').set('X-Forwarded-For', forwardedFor);

test('Visitors have their own rate limit, even with a made up address', async () => {
  expect((await get('203.0.113.1')).headers.ip).toBe('203.0.113.1');
  expect((await get('198.51.100.7, 203.0.113.1')).headers.ip).toBe('203.0.113.1');
  expect((await get('198.51.100.8, 203.0.113.1')).status).toBe(429);
  expect((await get('203.0.113.2')).status).toBe(200);
});

test('Responses are private and do not say what serves them', async () => {
  const { headers } = await get('203.0.113.3');
  expect(headers).toMatchObject({
    'cache-control': 'private, no-cache',
    'x-content-type-options': 'nosniff',
  });
  expect(headers).not.toHaveProperty('x-powered-by');
});
