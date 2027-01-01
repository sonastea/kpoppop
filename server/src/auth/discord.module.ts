import { Module } from '@nestjs/common';
import { DiscordController } from './discord.controller';
import { DiscordAuthService } from './discord.service';
import { PassportModule } from './passport.module';
import { DiscordStrategy } from './strategies/discord.strategy';

@Module({
  imports: [PassportModule],
  controllers: [DiscordController],
  providers: [DiscordAuthService, DiscordStrategy],
  exports: [DiscordAuthService],
})
export class DiscordAuthModule {}
