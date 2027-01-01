import { Injectable } from '@nestjs/common';
import { LogInGuard } from './log-in.guard';

/** Logs in with a username and password. */
@Injectable()
export class LoginSessionGuard extends LogInGuard('local') {}
