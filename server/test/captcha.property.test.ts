import { Logger, ServiceUnavailableException } from '@nestjs/common';
import * as fc from 'fast-check';
import { CaptchaService } from 'src/auth/captcha.service';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { badReply, createOutside, json, within } from './outside';

let outside: Awaited<ReturnType<typeof createOutside>>;
beforeAll(async () => {
  outside = await createOutside();
});
afterAll(() => outside.close());

test('Reports a wrong secret, and when Google can not be asked, but not a wrong answer', async () => {
  const report = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  for (const [body, status, isReported] of [
    [{ success: false, 'error-codes': ['invalid-input-secret'] }, 200, true],
    [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, 200, false],
    [{}, 500, true],
  ] as const) {
    report.mockClear();
    outside.respond(() => json(body, status));
    await new CaptchaService().verify('token').catch(() => {});
    expect(report).toHaveBeenCalledTimes(isReported ? 1 : 0);
  }
});

test('Only somebody who solved it gets through, whatever Google sends', async () => {
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  const codes = fc.constantFrom<unknown>(
    undefined,
    null,
    'invalid-input-secret',
    ['invalid-input-secret'],
    ['timeout-or-duplicate'],
    [null, 5, {}],
    {},
    5
  );
  const reply = fc.oneof(
    badReply.map((reply) => ({ reply, isSolved: false })),
    fc
      .constantFrom(400, 500, 503)
      .map((status) => ({ reply: json({ success: true }, status), isSolved: false })),
    fc
      .record({
        success: fc.constantFrom<unknown>(true, false, 'true', 1, null, undefined, {}, [true]),
        'error-codes': codes,
      })
      .map((body) => ({ reply: json(body), isSolved: body.success === true }))
  );

  await fc.assert(
    fc.asyncProperty(reply, async ({ reply, isSolved }) => {
      outside.respond(({ host, path }) => {
        expect(host + path).toBe('www.google.com/recaptcha/api/siteverify');
        return reply;
      });
      const result = await within(
        3000,
        new CaptchaService().verify('token').catch((error) => error)
      );
      if (isSolved) expect(result).toBe(true);
      // Asks to try again later, and isn't an error that nobody expected
      else expect(result === false || result instanceof ServiceUnavailableException).toBe(true);
    }),
    { numRuns: 300 }
  );
}, 60_000);
