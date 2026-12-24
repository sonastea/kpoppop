import { Catch, ArgumentsHost, ExceptionFilter, HttpException } from '@nestjs/common';
import { Response } from 'express';
import { BANNED_MESSAGE } from '../guards/session.guard';

@Catch(HttpException)
export class AuthenticatedFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    response.status(200).json({
      message: 'Invalid session.',
      // Lets the client explain why you're logged out
      ...(exception.message === BANNED_MESSAGE && { status: 'BANNED' }),
    });
  }
}
