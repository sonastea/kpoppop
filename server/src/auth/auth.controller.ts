import {
  Controller,
  Get,
  HttpCode,
  Session,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { UserService } from 'src/user/user.service';
import { DiscordAuthService } from './discord.service';
import { AuthenticatedFilter } from './filters/authenticated.filter';
import { SessionGuard } from './guards/session.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly userService: UserService,
    private readonly discordService: DiscordAuthService
  ) {}

  @UseGuards(SessionGuard)
  @UseFilters(AuthenticatedFilter)
  @HttpCode(200)
  @Get('session')
  async checkUser(@Session() session: Record<string, any>): Promise<object> {
    const { id, discordId } = session.passport.user;
    const user = await (id
      ? this.userService.findOne({ id })
      : this.discordService.findOne({ discordId }));
    // Their account doesn't exist anymore
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
