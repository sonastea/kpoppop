import { Module } from '@nestjs/common';
import { CaptchaModule } from 'src/auth/captcha.module';
import { PassportModule } from 'src/auth/passport.module';
import { InboxesModule } from 'src/inboxes/inboxes.module';
import { MemeModule } from 'src/meme/meme.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [CaptchaModule, InboxesModule, MemeModule, PassportModule],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
