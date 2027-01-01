import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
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
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, NoFilesInterceptor } from '@nestjs/platform-express';
import { seconds, SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { UserId, UserIdOrNobody } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { LoginSessionGuard } from 'src/auth/guards/login-session.guard';
import { RecaptchaGuard } from 'src/auth/guards/recaptcha.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { SessionGuard } from 'src/auth/guards/session.guard';
import { isProduction } from 'src/env';
/* import { MailService } from 'src/mail/mail.service'; */
import { MemeService } from 'src/meme/meme.service';
import { ParseIdPipe } from 'src/pipes/parse-id.pipe';
import { sessionCookie } from 'src/sessions';
import { storeImage } from 'src/storage/store-image';
import { uploadOptions } from 'src/storage/upload-options';
import { body, id, name, text } from 'src/validation';
import { UserService } from './user.service';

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
    private readonly memeService: MemeService
    // private readonly mailService: MailService,
  ) {}

  @UseGuards(RecaptchaGuard)
  @Post('register')
  async signupUser(
    @Res() res: Response,
    @Body({ schema: RegisterBody }) data: { username: string; password: string; email: string }
  ) {
    const user = await this.userService.createUser(data);
    // this.mailService.sendVerificationLink(user.email);
    return res.status('errors' in user ? 200 : 201).json(user);
  }

  @UseGuards(LoginSessionGuard)
  @Post('login')
  loginUser(@Req() req: Request) {
    return req.user;
  }

  @UseGuards(SessionGuard)
  @Get('profile/settings')
  async getUserSettings(@UserId() id: number) {
    const profile = await this.userService.getUserProfile(id);
    if (!profile) throw new NotFoundException('User not found.');
    return profile;
  }

  /** For everybody, or who is banned or did this in another tab would only see an error. */
  @HttpCode(205)
  @Post('logout')
  async logout(@Req() req: Request, @Res() res: Response) {
    const isLoggedIn = !!req.session.passport?.user;
    await new Promise<void>((resolve, reject) =>
      req.session.destroy((error) => (error ? reject(error) : resolve()))
    );
    // Otherwise the browser could have the cookie of a newer session by now
    if (isLoggedIn) res.clearCookie('connect.sid', sessionCookie());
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
    @UserId() id: number,
    @Body({ schema: ProfileBody }) { displayname }: { displayname?: string | null },
    @UploadedFiles() files?: { banner?: Express.Multer.File[]; photo?: Express.Multer.File[] }
  ) {
    const baseUrl = isProduction() ? 'https://images.kpoppop.com/' : 'https://test.kpoppop.com/';
    const store = async (file?: Express.Multer.File) => file && baseUrl + (await storeImage(file));
    const [banner, photo] = await Promise.all([
      store(files?.banner?.[0]),
      store(files?.photo?.[0]),
    ]);

    // Without what is undefined, that stays as it is
    const data = { displayname: displayname === '' ? null : displayname, banner, photo };
    return this.userService.updateProfile(id, data);
  }

  /** Whether to show when messages were seen, which works in both directions. */
  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Put('show_seen')
  async setShowSeen(
    @UserIdOrNobody() id: number,
    @Body('showSeen', ParseBoolPipe) showSeen: boolean
  ): Promise<{ success: boolean }> {
    return { success: await this.userService.setShowSeen(id, showSeen) };
  }

  /** For the badge in the nav. The chat server marks messages as read, in the same database. */
  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Get('messages/unread')
  async getUnreadCount(@UserIdOrNobody() id: number): Promise<{ count: number }> {
    return { count: await this.userService.countUnreadMessages(id) };
  }

  /** Shows the inbox while it's still connecting to the chat server, which has all messages. */
  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Get('messages/recent')
  getRecentMessages(@UserIdOrNobody() id: number) {
    return this.userService.getRecentConversations(id);
  }

  /** For scrolling up in a conversation, the chat server only sends the latest messages. */
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 60, ttl: seconds(60) } })
  @Get('messages/:convid')
  async getOlderMessages(
    @UserIdOrNobody() id: number,
    @Param('convid', ParseUUIDPipe) convid: string,
    @Query('before', ParseIntPipe) before: number
  ) {
    if (before < 1 || !Number.isSafeInteger(before))
      throw new BadRequestException('Validation failed (positive integer is expected)');

    const messages = await this.userService.getMessagesBefore(id, convid, before);
    // Also when it's a conversation of others, so that nobody can find out which ones exist
    if (!messages) throw new NotFoundException('Message not found.');
    return messages;
  }

  @Get('exists-:name')
  @SkipThrottle()
  getUserExists(@Param('name', { schema: text }) username: string) {
    return this.userService.getUserCard({ username });
  }

  @Get('id-:id')
  @SkipThrottle()
  getUserById(@Param('id', ParseIdPipe) id: number) {
    return this.userService.getUserCard({ id });
  }

  /** For scrolling down on a profile, which only comes with the newest posts. */
  @Get('id-:id/memes')
  @SkipThrottle()
  getMemesBefore(
    @Param('id', ParseIdPipe) id: number,
    @Query('before', ParseIdPipe) before: number
  ) {
    return this.memeService.byAuthor(id, before);
  }

  @Get(':name')
  @SkipThrottle()
  getUser(@Param('name', { schema: text }) username: string) {
    return this.userService.getUser(username);
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Put('add_social')
  @UseInterceptors(NoFilesInterceptor(uploadOptions))
  addSocialMediaLink(
    @UserId() userId: number,
    @Body({ schema: SocialMediaBody }) { title, url }: { title?: string | null; url: string }
  ) {
    // Others click on it, so it can't be something like `javascript:`
    if (!['http:', 'https:'].includes(URL.parse(url)?.protocol ?? ''))
      throw new BadRequestException('Links have to start with http:// or https://');
    return this.userService.addSocialMediaLink({ title, url, userId });
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Delete('delete_social')
  async deleteSocialMediaLink(
    @UserIdOrNobody() userId: number,
    @Body('uuid', ParseUUIDPipe) uuid: string
  ): Promise<{ success: boolean }> {
    return { success: await this.userService.deleteSocialMediaLink(uuid, userId) };
  }

  @UseGuards(SessionGuard)
  @Post('report_comment')
  async reportComment(
    @Body({ schema: ReportCommentBody }) data: { commentId: number; description: string },
    @UserId() reporterId: number
  ): Promise<{ message: string }> {
    await this.userService.reportComment({ ...data, reporterId });
    return { message: 'You successfully reported the comment.' };
  }

  @UseGuards(SessionGuard)
  @Post('report')
  async reportUser(
    @Body({ schema: ReportUserBody })
    { user, description }: { user: { id: number; username: string }; description: string },
    @UserId() reporterId: number
  ): Promise<{ message: string }> {
    const { username } = user;
    await this.userService.reportUser({ userId: user.id, username, description, reporterId });
    return { message: `You successfully reported ${username}.` };
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN'])
  @SkipThrottle()
  @Put('mod_user')
  modUser(@Body({ schema: UserBody }) { username, userId }: UserQuery) {
    const where = { username, id: userId };
    return this.userService.updateUser(where, { role: 'MODERATOR' }, ModeratedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN'])
  @SkipThrottle()
  @Put('unmod_user')
  unmodUser(@Body({ schema: UserBody }) { username, userId }: UserQuery) {
    const where = { username, id: userId };
    return this.userService.updateUser(where, { role: 'USER' }, ModeratedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN', 'MODERATOR'])
  @SkipThrottle()
  @Put('ban_user')
  async banUser(@Body({ schema: UserBody }) { username, userId }: UserQuery) {
    const where = { username, id: userId };
    await this.checkCanBan(where);
    return this.userService.updateUser(where, { status: 'BANNED' }, ModeratedUser);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN', 'MODERATOR'])
  @SkipThrottle()
  @Put('unban_user')
  async unbanUser(@Body({ schema: UserBody }) { username, userId }: UserQuery) {
    const where = { username, id: userId };
    await this.checkCanBan(where);
    return this.userService.updateUser(where, { status: 'ACTIVE' }, ModeratedUser);
  }

  /** Throws unless the user exists and isn't an admin. */
  private async checkCanBan(where: Prisma.UserWhereUniqueInput): Promise<void> {
    const suspect = await this.userService.findOne(where);
    if (!suspect) throw new NotFoundException('User not found.');

    if (suspect.role === 'ADMIN') {
      throw new ForbiddenException({
        status: 403,
        error: 'You do not have the authority to ban this person.',
      });
    }
  }
}
