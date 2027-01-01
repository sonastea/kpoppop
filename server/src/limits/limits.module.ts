import { Global, Module } from '@nestjs/common';
import { env } from 'src/env';
import { LimitsService } from './limits.service';

@Global()
@Module({
  providers: [
    { provide: LimitsService, useFactory: () => LimitsService.connect(env('REDIS_URL')) },
  ],
  exports: [LimitsService],
})
export class LimitsModule {}
