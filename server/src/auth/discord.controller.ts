import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Put,
  Res,
  Session,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Response } from 'express';
import { body, name, text } from 'src/validation';
import { DiscordAuthService } from './discord.service';
import { DiscordDeniedFilter } from './filters/discord-denied.filter';
import { DiscordGuard } from './guards/discord.guard';
import { SessionGuard } from './guards/session.guard';
import { SessionUser } from './session-user';
import { siteUrl } from './site-url';

const LinkBody = body({ username: text.required() });
const RegisterBody = body({ username: name.required(), email: name.required() });

type DiscordSession = { passport: { user: SessionUser } };

/** Sessions that started with a password don't have one. */
const discordIdOf = ({ passport }: DiscordSession) => {
  const { discordId } = passport.user;
  if (!discordId) throw new ForbiddenException('Log in with Discord first.');
  return discordId;
};

@Controller('auth/discord')
@UseGuards(ThrottlerGuard)
export class DiscordController {
  constructor(private readonly discordService: DiscordAuthService) {}

  @UseGuards(DiscordGuard)
  @Get('login')
  async login() {
    return;
  }

  @UseGuards(DiscordGuard)
  @UseFilters(DiscordDeniedFilter)
  @Get('redirect')
  @HttpCode(302)
  async redirect(@Res() res: Response) {
    // redirect after user logins with social account
    // check for existing local account with discord email
    // if user wants to link both accounts with same email, link them
    // otherwise make new account with choice of us username
    res.redirect(`${siteUrl()}/register/redirect`);
  }

  @UseGuards(SessionGuard)
  @HttpCode(200)
  @Get('linked')
  async linked(@Session() session: DiscordSession) {
    const account = await this.discordService.findOneWithCredentials(discordIdOf(session));
    if (account.user) return { linked: true };

    const discordUser = await this.discordService.getCurrentUser(account.accessToken);
    const linked = await this.discordService.findOneByEmail(discordUser.email);
    if (linked === true) return { linked };
    return { ...discordUser, SocialType: 'discord', ...linked };
  }

  @UseGuards(SessionGuard)
  @HttpCode(200)
  @Put('link')
  async link(
    @Session() session: DiscordSession,
    @Body({ schema: LinkBody }) { username }: { username: string }
  ) {
    const discordId = discordIdOf(session);
    const account = await this.discordService.findOneWithCredentials(discordId);

    // Only the owner of the account's email may link to it
    const discordUser = await this.discordService.getCurrentUser(account.accessToken);
    if (!discordUser.email || !discordUser.verified) return { linked: false };

    const where = { username, email: discordUser.email };
    return { linked: await this.discordService.linkUserToDiscord(where, discordId) };
  }

  @UseGuards(SessionGuard)
  @Post('register')
  async register(
    @Session() session: DiscordSession,
    @Res() res: Response,
    @Body({ schema: RegisterBody }) data: { email: string; username: string }
  ): Promise<any> {
    const user = await this.discordService.createLocalUserAndConnect(data, discordIdOf(session));
    return res.status('errors' in user ? 200 : 201).json(user);
  }
}
