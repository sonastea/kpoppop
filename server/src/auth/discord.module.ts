import { Module } from '@nestjs/common';
import { UserModule } from 'src/user/user.module';
import { UserService } from 'src/user/user.service';
import { DiscordAuthService } from './discord.service';
import { DiscordStrategy } from './strategies/discord.strategy';

@Module({
  imports: [UserModule],
  providers: [DiscordAuthService, DiscordStrategy, UserService],
  exports: [DiscordAuthService],
})
export class DiscordAuthModule {}
