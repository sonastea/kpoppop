import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** The only one that provides it, because each `PrismaService` has its own pool of connections. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
