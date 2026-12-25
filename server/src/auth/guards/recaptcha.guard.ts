import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CaptchaService } from '../captcha.service';

@Injectable()
export class RecaptchaGuard implements CanActivate {
  constructor(private readonly captcha: CaptchaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const { body } = ctx.switchToHttp().getRequest();
    if (!(await this.captcha.verify(body?.recaptcha))) throw new UnprocessableEntityException();
    return true;
  }
}
