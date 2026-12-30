import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  Session,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { seconds, SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Prisma, Role, User } from '@prisma/client';
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { getStorage } from 'firebase-admin/storage';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { LoginSessionGuard } from 'src/auth/guards/login-session.guard';
import { RecaptchaGuard } from 'src/auth/guards/recaptcha.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { SessionGuard } from 'src/auth/guards/session.guard';
import { whereSessionUser } from 'src/auth/session-user';
import { PrismaService } from 'src/database/prisma.service';
/* import { MailService } from 'src/mail/mail.service'; */
import * as cookieParser from 'cookie-parser';
import { UserService } from './user.service';
import * as path from 'path';

type UpdateProfileData = {
  displayname?: string;
  banner?: string;
  photo?: string;
};

type SocialMediaLinkData = {
  title?: string;
  url: string;
};

export type RegisterUserData = {
  id?: number;
  createdAt?: Date;
  username?: string;
  email?: string;
  displayname?: string;
  role?: string;
  errors?: { User: string };
};

@Controller('user')
@UseGuards(ThrottlerGuard)
export class UserController {
  constructor(
    private readonly userService: UserService,
    // private readonly mailService: MailService,
    private readonly prisma: PrismaService
  ) {}

  @UseGuards(RecaptchaGuard)
  @Post('register')
  async signupUser(
    @Res() res: Response,
    @Body() data: { username: string; password: string; email: string; recaptcha: string }
  ): Promise<User | RegisterUserData | object> {
    // Only pick these, the body could contain a role
    const { username, password, email } = data;
    const user = await this.userService.createUser({ username, password, email });
    // Check if user is valid
    if (user['errors']) {
      return res.status(200).json(user);
    } else {
      console.log(user);
      // this.mailService.sendVerificationLink(user.email);
      res.status(201).json(user);
    }
  }

  @UseGuards(LoginSessionGuard)
  @Post('login')
  async loginUser(@Req() req: Request): Promise<any> {
    return req.user;
  }

  @UseGuards(SessionGuard)
  @Get('profile/settings')
  async getUserSettings(@Session() session: Record<string, any>): Promise<any> {
    const { id, discordId } = session.passport.user;
    if (id) return this.userService.getUserProfile({ id });
    else return this.userService.getUserProfile({ discordId });
  }

  @UseGuards(SessionGuard)
  @HttpCode(205)
  @Post('logout')
  async logout(@Req() req: Request, @Res() res: Response): Promise<any> {
    let deleted: Prisma.SessionCreateInput;
    const sid = cookieParser.signedCookie(
      req.cookies['connect.sid'],
      process.env.SESSION_SECRET_KEY
    );

    if (sid) {
      deleted = await this.prisma.session.delete({ where: { sid } });
    }

    res.clearCookie('connect.sid', {
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      httpOnly: true,
      secure: true,
      domain: process.env.NODE_ENV === 'production' ? '.kpoppop.com' : null,
      sameSite: process.env.NODE_ENV === 'production' ? 'lax' : 'none',
    });

    if (deleted.sid === sid) {
      return res.send('Logout successfull.');
    }

    return res.status(404).send('Session not found.');
  }

  @UseGuards(SessionGuard)
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'banner', maxCount: 1 },
      { name: 'photo', maxCount: 1 },
    ])
  )
  @HttpCode(200)
  @Post('update_profile')
  async updateProfile(
    @Req() req: Request,
    @Res() res: Response,
    @UploadedFiles() files: { banner?: Express.Multer.File[]; photo?: Express.Multer.File[] }
  ): Promise<any> {
    const { id, discordId } = req.session.passport.user;
    const data: UpdateProfileData = { displayname: req.body.displayname };

    const baseUrl =
      process.env.NODE_ENV === 'production'
        ? 'https://images.kpoppop.com/'
        : 'https://test.kpoppop.com/';

    for (const key in files) {
      const uuid = randomUUID();
      const fileName = uuid + path.extname(files[key][0].originalname);
      const url = baseUrl + fileName;
      data[key] = url;

      // The page reloads after this, and would request the file before it exists
      await getStorage()
        .bucket()
        .file(fileName)
        .save(files[key][0].buffer, {
          metadata: {
            metadata: {
              contentType: files[key][0].mimetype,
            },
          },
        });
    }

    if (data.displayname === '') data.displayname = null;

    let user: User;
    if (id) user = await this.userService.updateProfile({ id }, data);
    if (discordId) user = await this.userService.updateProfile({ discordId }, data);
    return res.json(user);
  }

  /** Whether to show when messages were seen, which works in both directions. */
  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Put('show_seen')
  async setShowSeen(
    @Session() session: Record<string, any>,
    @Body('showSeen', ParseBoolPipe) showSeen: boolean
  ): Promise<{ success: boolean }> {
    return { success: await this.userService.setShowSeen(session.passport.user, showSeen) };
  }

  /** For the badge in the nav. The chat server marks messages as read, in the same database. */
  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Get('messages/unread')
  async getUnreadCount(@Session() session: Record<string, any>): Promise<{ count: number }> {
    return { count: await this.userService.countUnreadMessages(session.passport.user) };
  }

  /** Shows the inbox while it's still connecting to the chat server, which has all messages. */
  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Get('messages/recent')
  async getRecentMessages(@Session() session: Record<string, any>): Promise<any> {
    return this.userService.getRecentConversations(session.passport.user);
  }

  /** For scrolling up in a conversation, the chat server only sends the latest messages. */
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 60, ttl: seconds(60) } })
  @Get('messages/:convid')
  async getOlderMessages(
    @Session() session: Record<string, any>,
    @Param('convid', ParseUUIDPipe) convid: string,
    @Query('before', ParseIntPipe) before: number
  ): Promise<any> {
    if (before < 1 || !Number.isSafeInteger(before))
      throw new BadRequestException('Validation failed (positive integer is expected)');

    const user = session.passport.user;
    const messages = await this.userService.getMessagesBefore(user, convid, before);
    // Also when it's a conversation of others, so that nobody can find out which ones exist
    if (!messages) throw new NotFoundException('Message not found.');
    return messages;
  }

  @Get('exists-:name')
  @SkipThrottle()
  async getUserExists(@Res() res: Response, @Param('name') username: string): Promise<any> {
    return res.json(await this.userService.getUserCard({ username }));
  }

  @Get('id-:id')
  @SkipThrottle()
  async getUserById(@Res() res: Response, @Param('id') userID: string): Promise<any> {
    if (userID === undefined) return res.status(400).send('Invalid url request').end();

    const id = parseInt(userID, 10);
    return res.json(await this.userService.getUserCard({ id }));
  }

  @Get(':name')
  @SkipThrottle()
  async getUser(@Res() res: Response, @Param('name') username: string): Promise<any> {
    const user = await this.userService.getUser({ username });

    if (user['errors']) {
      return res.status(200).json(user).end();
    }
    return res.json(user);
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Put('add_social')
  @UseInterceptors(FileInterceptor('file'))
  async addSocialMediaLink(
    @Req() req: Request,
    @UploadedFile() _file: Express.Multer.File
  ): Promise<any> {
    const { id, discordId } = req.session.passport.user;
    // Others click on it, so it can't be something like `javascript:`
    if (!/^https?:$/.test(URL.parse(req.body.url)?.protocol))
      throw new BadRequestException('Links have to start with http:// or https://');
    const data: SocialMediaLinkData = { title: req.body.title, url: req.body.url };
    if (id) {
      return await this.userService.addSocialMediaLink({
        ...data,
        user: { connect: { id } },
      });
    }
    if (discordId) {
      const user = await this.prisma.discordUser.findUnique({ where: { discordId } });
      const u = await this.userService.addSocialMediaLink({
        ...data,
        user: { connect: { id: user.userId } },
      });
      return u;
    }
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Delete('delete_social')
  async deleteSocialMediaLink(@Req() req: Request, @Res() res: Response): Promise<any> {
    const { uuid } = req.body;
    const user = whereSessionUser(req.session.passport.user);
    const success = await this.userService.deleteSocialMediaLink({ uuid, user });
    return res.json({ success });
  }

  @UseGuards(SessionGuard)
  @Post('report_comment')
  async reportComment(
    @Res() res: Response,
    @Body() body: { commentId: number; description: string },
    @Session() session: Record<string, any>
  ): Promise<any> {
    const { commentId, description } = body;

    // Check if user is logged in through local-account or discord
    const { id: reporterId, discordId: reporterDiscordId } = session.passport.user;
    let reporter: { id: number };
    if (reporterId) {
      reporter = { id: reporterId };
    } else {
      reporter = { id: reporterDiscordId };
      const user = await this.prisma.discordUser.findUnique({
        where: { discordId: reporterDiscordId },
      });
      reporter = { id: user.userId };
    }

    const reported = await this.userService.reportComment({
      description: description,
      comment: {
        connect: {
          id: commentId,
        },
      },
      reporter: {
        connect: reporter,
      },
    });

    if (reported.id) {
      res.json({ message: `You successfully reported the comment.` });
    } else {
      res.status(400).json({ message: 'Error processing your report' });
    }
  }

  @UseGuards(SessionGuard)
  @Post('report')
  async reportUser(
    @Res() res: Response,
    @Body() body: { user: { id: number; username: string }; description: string },
    @Session() session: Record<string, any>
  ): Promise<any> {
    const {
      user: { id, username },
      description,
    } = body;

    // Check if user is logged in through local-account or discord
    const { id: reporterId, discordId: reporterDiscordId } = session.passport.user;
    let reporter: { id: number };
    if (reporterId) {
      reporter = { id: reporterId };
    } else {
      reporter = { id: reporterDiscordId };
      const user = await this.prisma.discordUser.findUnique({
        where: { discordId: reporterDiscordId },
      });
      reporter = { id: user.userId };
    }

    const reported = await this.userService.reportUser({
      description: description,
      username: username,
      user: {
        connect: { id },
      },
      reporter: {
        connect: reporter,
      },
    });

    if (reported.id) {
      res.json({ message: `You successfully reported ${reported.username}.` });
    } else {
      res.status(400).json({ message: 'Error processing your report' });
    }
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN')
  @SkipThrottle()
  @Put('mod_user')
  async modUser(
    @Res() res: Response,
    @Body() data: { username?: string; userId?: number }
  ): Promise<any> {
    const { username, userId } = data;
    const moddedUser = await this.userService.modUser(
      { username: username, id: userId },
      { role: 'MODERATOR' },
      {
        id: true,
        username: true,
        status: true,
      }
    );
    res.json(moddedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN')
  @SkipThrottle()
  @Put('unmod_user')
  async unmodUser(
    @Res() res: Response,
    @Body() data: { username?: string; userId?: number }
  ): Promise<any> {
    const { username, userId } = data;
    const unmoddedUser = await this.userService.unmodUser(
      { username: username, id: userId },
      { role: 'USER' },
      {
        id: true,
        username: true,
        status: true,
      }
    );
    res.json(unmoddedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('ban_user')
  async banUser(
    @Res() res: Response,
    @Body() data: { username?: string; userId?: number }
  ): Promise<any> {
    const where = { username: data.username, id: data.userId };
    await this.checkCanBan(where);

    const bannedUser = await this.userService.banUser(
      where,
      { status: 'BANNED' },
      {
        id: true,
        username: true,
        status: true,
      }
    );
    res.json(bannedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('unban_user')
  async unbanUser(
    @Res() res: Response,
    @Body() data: { username?: string; userId?: number }
  ): Promise<any> {
    const where = { username: data.username, id: data.userId };
    await this.checkCanBan(where);

    const unbannedUser = await this.userService.unbanUser(
      where,
      { status: 'ACTIVE' },
      {
        id: true,
        username: true,
        status: true,
      }
    );
    res.json(unbannedUser);
  }

  /** Throws unless the user exists and isn't an admin. */
  private async checkCanBan(where: Prisma.UserWhereUniqueInput): Promise<void> {
    const suspect = await this.userService.findOne(where);
    if (!suspect) throw new NotFoundException('User not found.');

    if (suspect.role === Role.ADMIN) {
      throw new HttpException(
        {
          status: HttpStatus.FORBIDDEN,
          error: 'You do not have the authority to ban this person.',
        },
        HttpStatus.FORBIDDEN
      );
    }
  }
}
