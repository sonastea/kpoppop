import { Module } from '@nestjs/common';
import { PrismaSessionStore } from 'src/store/prisma-session-store';
import { UserModule } from 'src/user/user.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CaptchaModule } from './captcha.module';
import { DiscordAuthModule } from './discord.module';
import { LocalSerializer } from './serializers/local.serializer';
import { LocalStrategy } from './strategies/local.strategy';

@Module({
  imports: [CaptchaModule, DiscordAuthModule, UserModule],
  controllers: [AuthController],
  providers: [AuthService, LocalSerializer, LocalStrategy, PrismaSessionStore],
})
export class AuthModule {}
