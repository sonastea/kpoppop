import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { messageOf } from 'src/errors';

@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  /** Whether `token` is from somebody who solved a captcha. Each one only works once. */
  async verify(token: unknown): Promise<boolean> {
    if (!token || typeof token !== 'string') return false;

    let data: { success: boolean; 'error-codes'?: unknown };
    try {
      const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        // Not in the URL, where the token could add parameters of its own
        // Without a secret Google says so, which is logged below
        body: new URLSearchParams({
          secret: process.env.RECAPTCHA_SECRET ?? '',
          response: token,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      data = await response.json();
      if (typeof data?.success !== 'boolean') throw new Error('There is no verdict');
    } catch (error) {
      this.logger.error(`Unable to verify a captcha: ${messageOf(error)}`);
      throw new ServiceUnavailableException();
    }

    // Anything else is up to the visitor, this is ours to fix
    if (JSON.stringify(data['error-codes'])?.includes('-input-secret')) {
      this.logger.error('RECAPTCHA_SECRET is missing or invalid.');
    }
    return data.success;
  }
}
