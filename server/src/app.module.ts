import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { MulterModule } from '@nestjs/platform-express';
import { seconds, ThrottlerModule } from '@nestjs/throttler';
import * as Joi from 'joi';
import { memoryStorage } from 'multer';
import { AuthController } from './auth/auth.controller';
import { AuthModule } from './auth/auth.module';
import { CaptchaService } from './auth/captcha.service';
import { DiscordController } from './auth/discord.controller';
import { DiscordAuthModule } from './auth/discord.module';
import { LocalSerializer } from './auth/serializers/local.serializer';
import { LocalStrategy } from './auth/strategies/local.strategy';
import { PrismaService } from './database/prisma.service';
import { BotModule } from './discord/bot.module';
// import { MailController } from './mail/mail.controller';
// import { MailModule } from './mail/mail.module';
import { LimitsModule } from './limits/limits.module';
import { LimitsService } from './limits/limits.service';
import { LoggerModule } from './logger/my-logger.module';
import { MemeController } from './meme/meme.controller';
import { MemeService } from './meme/meme.service';
import { UserController } from './user/user.controller';
import { UserService } from './user/user.service';
import { AppController } from './app.controller';

@Module({
  imports: [
    AuthModule,
    BotModule,
    DiscordAuthModule,
    LimitsModule,
    LoggerModule,
    // MailModule,
    ConfigModule.forRoot({
      envFilePath: ['.env.development.local', '.env.development'],
      isGlobal: true,
      validationSchema: Joi.object({
        DISCORDBOT_TOKEN: Joi.string().required(),
        DISCORDBOT_WEBHOOK: Joi.string().required(),
        DISCORD_CALLBACK_URL: Joi.string().required(),
        JWT_VERIFICATION_SECRET: Joi.string().required(),
        JWT_VERIFICATION_EXPIRATION_TIME: Joi.string().required(),
        EMAIL_CONFIRMATION_URL: Joi.string().required(),
        MAIL_USER: Joi.string().required(),
        MAIL_PASSWORD: Joi.string().required(),
        NODE_ENV: Joi.string()
          .valid('development', 'preview', 'production', 'test')
          .default('production'),
        SESSION_SECRET_KEY: Joi.string().required(),
        STORAGE_BUCKET: Joi.string()
          .valid('images.kpoppop.com', 'test.kpoppop.com')
          .default('images.kpoppop.com')
          .required(),
        THROTTLE_TTL: Joi.number().required(),
        THROTTLE_LIMIT: Joi.number().required(),
        PORT: Joi.number().required(),
        RECAPTCHA_SECRET: Joi.string().required(),
        REDIS_URL: Joi.string().required(),
      }),
    }),
    MulterModule.registerAsync({
      useFactory: () => ({
        storage: memoryStorage(),
        dest: './files',
      }),
    }),
    PassportModule.register({ session: true }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService, LimitsService],
      useFactory: (config: ConfigService, storage: LimitsService) => ({
        storage,
        throttlers: [
          {
            // In seconds, but the throttler wants milliseconds
            ttl: seconds(config.getOrThrow<number>('THROTTLE_TTL')),
            limit: config.getOrThrow<number>('THROTTLE_LIMIT'),
          },
        ],
      }),
    }),
  ],
  controllers: [
    AppController,
    AuthController,
    DiscordController,
    //MailController,
    MemeController,
    UserController,
  ],
  providers: [
    CaptchaService,
    PrismaService,
    MemeService,
    UserService,
    LocalStrategy,
    LocalSerializer,
  ],
})
export class AppModule {}
