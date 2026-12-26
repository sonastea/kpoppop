import { Global, Module } from '@nestjs/common';
import { LimitsService } from './limits.service';

@Global()
@Module({
  providers: [
    { provide: LimitsService, useFactory: () => LimitsService.connect(process.env.REDIS_URL!) },
  ],
  exports: [LimitsService],
})
export class LimitsModule {}
