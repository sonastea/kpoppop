import { Body, Controller, Get, HttpCode, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { orThrow } from 'src/database/models';
import { DiscordAuthService } from './discord.service';
import { DiscordGuard } from './guards/discord.guard';
import { SessionGuard } from './guards/session.guard';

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
  @Get('redirect')
  @HttpCode(302)
  async redirect(@Res() res: Response) {
    const DOMAIN =
      process.env.NODE_ENV === 'development' ? 'https://localhost:3000' : 'https://kpoppop.com';
    // redirect after user logins with social account
    // check for existing local account with discord email
    // if user wants to link both accounts with same email, link them
    // otherwise make new account with choice of us username
    res.redirect(`${DOMAIN}/register/redirect`);
  }

  @UseGuards(SessionGuard)
  @HttpCode(200)
  @Get('linked')
  async linked(@Req() req: Request, @Res() res: Response) {
    const { discordId } = req.session.passport!.user!;
    const d = orThrow(await this.discordService.findOneWithCredentials(discordId));
    if (d.user) {
      res.json({ linked: true });
    } else {
      const discordUser = await this.discordService.getCurrentUser(d.accessToken!);
      const linked = await this.discordService.findOneByEmail(discordUser.email);

      if (linked === true) res.json({ linked });
      else res.json({ ...discordUser, SocialType: 'discord', ...linked });
    }
  }

  @UseGuards(SessionGuard)
  @HttpCode(200)
  @Put('link')
  async link(@Req() req: Request, @Res() res: Response) {
    const { discordId } = req.session.passport!.user!;
    const account = await this.discordService.findOneWithCredentials(discordId);
    if (!account) return res.json({ linked: false });

    // Only the owner of the account's email may link to it
    const discordUser = await this.discordService.getCurrentUser(account.accessToken!);
    if (!discordUser.email || !discordUser.verified) return res.json({ linked: false });

    const linked = await this.discordService.linkUserToDiscord(
      { username: req.body.username, email: discordUser.email },
      account.discordId
    );
    res.json({ linked });
  }

  @UseGuards(SessionGuard)
  @Post('register')
  async register(
    @Req() req: Request,
    @Res() res: Response,
    @Body() data: { email: string; username: string }
  ): Promise<any> {
    const { discordId } = req.session.passport!.user!;
    // Only pick these, the body could contain a role
    const { username, email } = data;
    if (await this.discordService.isTaken({ username, email })) {
      res.status(200).json({
        errors: {
          User: 'The username and/or email is already taken.',
        },
      });
    } else {
      const user = await this.discordService.createLocalUserAndConnect(discordId!, {
        username,
        email,
      });
      res.status(201).json(user);
    }
  }
}
