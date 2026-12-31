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
import { seconds, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Response } from 'express';
import Joi from 'joi';
import { body, name, text } from 'src/validation';
import { DiscordAuthService, verifiedEmailOf } from './discord.service';
import { DiscordRedirectFilter } from './filters/discord-redirect.filter';
import { DiscordGuard } from './guards/discord.guard';
import { SessionGuard } from './guards/session.guard';
import { SessionUser } from './session-user';
import { siteUrl } from './site-url';

const LinkBody = body({ username: text.required(), password: text, reset: Joi.boolean() });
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
  @UseFilters(DiscordRedirectFilter)
  @Get('login')
  async login() {
    return;
  }

  @UseGuards(DiscordGuard)
  @UseFilters(DiscordRedirectFilter)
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
    const discordId = discordIdOf(session);
    const account = await this.discordService.findOneWithCredentials(discordId);
    if (account.user) return { linked: true };

    const discordUser = await this.discordService.getCurrentUser(discordId, account.accessToken);
    const linked = await this.discordService.findOneByEmail(verifiedEmailOf(discordUser));
    return { ...discordUser, SocialType: 'discord', ...linked };
  }

  @UseGuards(SessionGuard)
  // Can be used to try passwords
  @Throttle({ default: { limit: 10, ttl: seconds(60) } })
  @HttpCode(200)
  @Put('link')
  async link(
    @Session() session: DiscordSession,
    @Body({ schema: LinkBody })
    { username, ...proof }: { username: string; password?: string; reset?: boolean }
  ) {
    const discordId = discordIdOf(session);
    const account = await this.discordService.findOneWithCredentials(discordId);

    // Only the owner of the account's email may link to it
    const email = verifiedEmailOf(
      await this.discordService.getCurrentUser(discordId, account.accessToken)
    );
    if (!email) return { linked: false };

    return this.discordService.linkUserToDiscord({ username, email }, discordId, proof);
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
