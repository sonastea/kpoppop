import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { seconds, ThrottlerModule } from '@nestjs/throttler';
import * as Joi from 'joi';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { BotModule } from './discord/bot.module';
// import { MailModule } from './mail/mail.module';
import { LimitsModule } from './limits/limits.module';
import { LimitsService } from './limits/limits.service';
import { LoggerModule } from './logger/my-logger.module';
import { MemeModule } from './meme/meme.module';
import { UserModule } from './user/user.module';

@Module({
  imports: [
    AuthModule,
    BotModule,
    DatabaseModule,
    LimitsModule,
    LoggerModule,
    // MailModule,
    MemeModule,
    UserModule,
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
  controllers: [AppController],
})
export class AppModule {}
