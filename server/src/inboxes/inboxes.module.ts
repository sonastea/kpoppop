import { Module } from '@nestjs/common';
import { env } from 'src/env';
import { InboxesService } from './inboxes.service';

@Module({
  providers: [
    { provide: InboxesService, useFactory: () => InboxesService.connect(env('REDIS_URL')) },
  ],
  exports: [InboxesService],
})
export class InboxesModule {}
