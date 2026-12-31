import { ArgumentsHost, BadRequestException, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

/** Somebody closed the page while uploading. Nobody gets the response, but it isn't our error. */
@Catch()
export class AbortedUploadFilter extends BaseExceptionFilter {
  catch(error: Error, host: ArgumentsHost) {
    const isAborted = ['Request aborted', 'Request closed'].includes(error?.message);
    super.catch(isAborted ? new BadRequestException(error.message) : error, host);
  }
}
