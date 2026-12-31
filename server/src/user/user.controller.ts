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
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, NoFilesInterceptor } from '@nestjs/platform-express';
import { seconds, SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Prisma, Role } from '@prisma/client';
import { Request, Response } from 'express';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { LoginSessionGuard } from 'src/auth/guards/login-session.guard';
import { RecaptchaGuard } from 'src/auth/guards/recaptcha.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { SessionGuard } from 'src/auth/guards/session.guard';
import { sessionUserId, whereSessionUser } from 'src/auth/session-user';
import { PrismaService } from 'src/database/prisma.service';
/* import { MailService } from 'src/mail/mail.service'; */
import { UserService } from './user.service';
import { ParseIdPipe } from 'src/pipes/parse-id.pipe';
import { storeImage } from 'src/storage/store-image';
import { uploadOptions } from 'src/storage/upload-options';
import { body, id, name, text } from 'src/validation';

type UpdateProfileData = {
  displayname?: string;
  banner?: string;
  photo?: string;
};

const RegisterBody = body({
  username: name.required(),
  password: text.required(),
  email: name.required(),
});
const ProfileBody = body({ displayname: text.allow('', null) });
const SocialMediaBody = body({ title: text.allow('', null), url: text.required() });
const ReportCommentBody = body({
  commentId: id.required(),
  description: text.allow('').required(),
});
const ReportUserBody = body({
  user: body({ id: id.required(), username: text.required() }),
  description: text.allow('').required(),
});
const UserBody = body({ username: text, userId: id }).or('username', 'userId');

type UserQuery = { username?: string; userId?: number };

const ModeratedUser = { id: true, username: true, status: true } satisfies Prisma.UserSelect;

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
    @Body({ schema: RegisterBody }) data: { username: string; password: string; email: string }
  ): Promise<any> {
    const user = await this.userService.createUser(data);
    // this.mailService.sendVerificationLink(user.email);
    return res.status('errors' in user ? 200 : 201).json(user);
  }

  @UseGuards(LoginSessionGuard)
  @Post('login')
  async loginUser(@Req() req: Request): Promise<any> {
    return req.user;
  }

  @UseGuards(SessionGuard)
  @Get('profile/settings')
  async getUserSettings(@Session() session: Record<string, any>): Promise<any> {
    const id = await sessionUserId(this.prisma, session.passport.user);
    const profile = await this.userService.getUserProfile(id);
    if (!profile) throw new NotFoundException('User not found.');
    return profile;
  }

  @UseGuards(SessionGuard)
  @HttpCode(205)
  @Post('logout')
  async logout(@Req() req: Request, @Res() res: Response): Promise<any> {
    // Also when another tab just did this
    await new Promise<void>((resolve, reject) =>
      req.session.destroy((error) => (error ? reject(error) : resolve()))
    );
    res.clearCookie('connect.sid', {
      httpOnly: true,
      secure: true,
      domain: process.env.NODE_ENV === 'production' ? '.kpoppop.com' : null,
      sameSite: process.env.NODE_ENV === 'production' ? 'lax' : 'none',
    });
    return res.end();
  }

  @UseGuards(SessionGuard)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'banner', maxCount: 1 },
        { name: 'photo', maxCount: 1 },
      ],
      uploadOptions
    )
  )
  @HttpCode(200)
  @Post('update_profile')
  async updateProfile(
    @Session() session: Record<string, any>,
    @Body({ schema: ProfileBody }) { displayname }: { displayname?: string | null },
    @UploadedFiles() files: { banner?: Express.Multer.File[]; photo?: Express.Multer.File[] }
  ): Promise<any> {
    const id = await sessionUserId(this.prisma, session.passport.user);
    const data: UpdateProfileData = { displayname: displayname === '' ? null : displayname };

    const baseUrl =
      process.env.NODE_ENV === 'production'
        ? 'https://images.kpoppop.com/'
        : 'https://test.kpoppop.com/';
    await Promise.all(
      (['banner', 'photo'] as const).map(async (key) => {
        const file = files?.[key]?.[0];
        if (file) data[key] = baseUrl + (await storeImage(file));
      })
    );

    return this.userService.updateProfile(id, data);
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
  async getUserExists(@Param('name', { schema: text }) username: string): Promise<any> {
    return this.userService.getUserCard({ username });
  }

  @Get('id-:id')
  @SkipThrottle()
  async getUserById(@Param('id', ParseIdPipe) id: number): Promise<any> {
    return this.userService.getUserCard({ id });
  }

  /** For scrolling down on a profile, which only comes with the newest posts. */
  @Get('id-:id/memes')
  @SkipThrottle()
  async getMemesBefore(
    @Param('id', ParseIdPipe) id: number,
    @Query('before', ParseIdPipe) before: number
  ): Promise<any> {
    return this.userService.getMemes(id, before);
  }

  @Get(':name')
  @SkipThrottle()
  async getUser(@Param('name', { schema: text }) username: string): Promise<any> {
    return this.userService.getUser({ username });
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Put('add_social')
  @UseInterceptors(NoFilesInterceptor(uploadOptions))
  async addSocialMediaLink(
    @Session() session: Record<string, any>,
    @Body({ schema: SocialMediaBody }) { title, url }: { title?: string; url: string }
  ): Promise<any> {
    // Others click on it, so it can't be something like `javascript:`
    if (!/^https?:$/.test(URL.parse(url)?.protocol))
      throw new BadRequestException('Links have to start with http:// or https://');
    const userId = await sessionUserId(this.prisma, session.passport.user);
    return this.userService.addSocialMediaLink({ title, url, userId });
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Delete('delete_social')
  async deleteSocialMediaLink(
    @Session() session: Record<string, any>,
    @Body('uuid', ParseUUIDPipe) uuid: string
  ): Promise<{ success: boolean }> {
    const user = whereSessionUser(session.passport.user);
    return { success: await this.userService.deleteSocialMediaLink({ uuid, user }) };
  }

  @UseGuards(SessionGuard)
  @Post('report_comment')
  async reportComment(
    @Body({ schema: ReportCommentBody }) data: { commentId: number; description: string },
    @Session() session: Record<string, any>
  ): Promise<{ message: string }> {
    const reporterId = await sessionUserId(this.prisma, session.passport.user);
    await this.userService.reportComment({ ...data, reporterId });
    return { message: 'You successfully reported the comment.' };
  }

  @UseGuards(SessionGuard)
  @Post('report')
  async reportUser(
    @Body({ schema: ReportUserBody })
    { user, description }: { user: { id: number; username: string }; description: string },
    @Session() session: Record<string, any>
  ): Promise<{ message: string }> {
    const reporterId = await sessionUserId(this.prisma, session.passport.user);
    const { username } = user;
    await this.userService.reportUser({ userId: user.id, username, description, reporterId });
    return { message: `You successfully reported ${username}.` };
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN')
  @SkipThrottle()
  @Put('mod_user')
  async modUser(@Body({ schema: UserBody }) { username, userId }: UserQuery): Promise<any> {
    const where = { username, id: userId };
    return this.userService.updateUser(where, { role: 'MODERATOR' }, ModeratedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN')
  @SkipThrottle()
  @Put('unmod_user')
  async unmodUser(@Body({ schema: UserBody }) { username, userId }: UserQuery): Promise<any> {
    const where = { username, id: userId };
    return this.userService.updateUser(where, { role: 'USER' }, ModeratedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('ban_user')
  async banUser(@Body({ schema: UserBody }) { username, userId }: UserQuery): Promise<any> {
    const where = { username, id: userId };
    await this.checkCanBan(where);
    return this.userService.updateUser(where, { status: 'BANNED' }, ModeratedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('unban_user')
  async unbanUser(@Body({ schema: UserBody }) { username, userId }: UserQuery): Promise<any> {
    const where = { username, id: userId };
    await this.checkCanBan(where);
    return this.userService.updateUser(where, { status: 'ACTIVE' }, ModeratedUser);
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
