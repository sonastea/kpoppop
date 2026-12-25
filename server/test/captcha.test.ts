import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { CaptchaService } from 'src/auth/captcha.service';
import { beforeEach, expect, test, vi } from 'vitest';

const captcha = new CaptchaService();
const google = vi.fn<typeof fetch>();

beforeEach(() => {
  google.mockReset();
  vi.stubGlobal('fetch', google);
  vi.stubEnv('RECAPTCHA_SECRET', 'our-secret');
});

test('Only accepts what Google says is solved', async () => {
  google.mockResolvedValueOnce(Response.json({ success: true }));
  expect(await captcha.verify('token')).toBe(true);
  google.mockResolvedValueOnce(
    Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] })
  );
  expect(await captcha.verify('token')).toBe(false);
});

test('Sends the token as it is, without letting it add parameters', async () => {
  google.mockResolvedValueOnce(Response.json({ success: false }));
  const token = 'token&secret=somebody-else#';
  await captcha.verify(token);

  const [url, { body }] = google.mock.calls[0];
  expect(url).toBe('https://www.google.com/recaptcha/api/siteverify');
  expect([...(body as URLSearchParams)]).toEqual([
    ['secret', 'our-secret'],
    ['response', token],
  ]);
});

test.each([undefined, null, '', ['token'], { token: 1 }])(
  "Doesn't ask Google about %j",
  async (token) => {
    expect(await captcha.verify(token)).toBe(false);
    expect(google).not.toHaveBeenCalled();
  }
);

test.each([
  ['can not be reached', () => Promise.reject(new TypeError('fetch failed'))],
  ['has an error', async () => new Response('Oops', { status: 502 })],
  ['sends something else', async () => new Response('<html>')],
])('Lets nobody through when Google %s', async (_reason, response) => {
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  google.mockImplementationOnce(response);
  await expect(captcha.verify('token')).rejects.toThrow(ServiceUnavailableException);
});
