import { PassportSerializer } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { UserService } from 'src/user/user.service';
import { DiscordAuthService } from '../discord.service';
import { SessionUser } from '../session-user';

@Injectable()
export class LocalSerializer extends PassportSerializer {
  constructor(
    private readonly userService: UserService,
    private readonly discordService: DiscordAuthService
  ) {
    super();
  }

  async serializeUser(user: SessionUser, done: CallableFunction) {
    // From Discord it also has an `id`, which isn't the one of a user
    if (user.discordId) done(null, { discordId: user.discordId });
    else done(null, { id: user.id });
  }

  async deserializeUser({ id, discordId }: SessionUser, done: CallableFunction) {
    try {
      const user = await (id
        ? this.userService.findOne({ id })
        : this.discordService.findOne({ discordId }));
      done(null, user);
    } catch (error) {
      done(error);
    }
  }
}
