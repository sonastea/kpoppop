import { Module } from '@nestjs/common';
import { MemeService } from './meme.service';

@Module({
  providers: [MemeService],
  exports: [MemeService],
})
export class MemeModule {}
