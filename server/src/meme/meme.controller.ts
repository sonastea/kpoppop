import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { seconds, SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { MemeResource } from '@prisma/client';
import Joi from 'joi';
import { UserId, UserIdOrNobody, Visitor } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { SessionGuard } from 'src/auth/guards/session.guard';
import { SessionUser } from 'src/auth/session-user';
import { ParseIdPipe } from 'src/pipes/parse-id.pipe';
import { measureImage } from 'src/storage/measure-image';
import { storeImage } from 'src/storage/store-image';
import { uploadOptions } from 'src/storage/upload-options';
import { body, id, MAX_ID, shortText, text } from 'src/validation';
import { linkPreview } from './link-preview';
import { MemeService } from './meme.service';
import { FileNsfwDetector, MulterFileExt } from './pipes/file-nsfw-detector';
import { FileSizeExtValidator } from './pipes/file-size-ext';

const photoBaseUrl = 'https://ik.imagekit.io/qxhlbjhesx/';

const MemeBody = body({
  title: shortText(320).required(),
  // Whether the site found something in the picture that a moderator should look at
  flagged: Joi.boolean().default(false),
});
const PageBody = body({ cursor: Joi.number().integer().min(0).max(MAX_ID).default(0) });
const CommentBody = body({ comment: shortText(640).required() });
const ReportBody = body({ id: id.required(), description: text.allow('').required() });

@Controller('meme')
@UseGuards(ThrottlerGuard)
export class MemeController {
  constructor(private readonly memeService: MemeService) {}

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @UseInterceptors(FileInterceptor('file', uploadOptions))
  @Post('submit')
  async createMeme(
    @UploadedFile(new FileSizeExtValidator(), new FileNsfwDetector()) file: MulterFileExt,
    @Body({ schema: MemeBody }) { title, flagged }: { title: string; flagged: boolean },
    @UserId() authorId: number
  ) {
    return this.memeService.createMeme({
      title,
      url: photoBaseUrl + (await storeImage(file)),
      ...measureImage(file.buffer),
      resource: MemeResource.URL,
      authorId,
      flagged: flagged || file.flagged,
      active: flagged ? false : file.active,
    });
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @Put('remove/:id')
  removeMeme(@Param('id', ParseIdPipe) memeId: number, @UserIdOrNobody() authorId: number) {
    return this.memeService.removeMeme(memeId, authorId);
  }

  /** The newest posts when `cursor` is 0, and otherwise the ones before that post. */
  @Post('posts')
  @SkipThrottle()
  getMemes(
    @Body({ schema: PageBody }) { cursor }: { cursor: number },
    @Visitor() visitor?: SessionUser
  ) {
    return this.memeService.newest(cursor || undefined, visitor);
  }

  // Has to come before `:id`
  @Get('popular')
  @SkipThrottle()
  // Revalidate before reusing thumbnails: a post may have just been hidden.
  @Header('Cache-Control', 'no-cache')
  getPopularMemes() {
    return this.memeService.popular(6);
  }

  /** For other sites, see nginx/kpoppop_web.conf */
  @Get(':id/preview')
  @SkipThrottle()
  @Header('Content-Type', 'text/html; charset=utf-8')
  async getLinkPreview(@Param('id', ParseIdPipe) id: number): Promise<string> {
    const meme = await this.memeService.findPreview(id);
    if (!meme) throw new NotFoundException('Post not found.');
    return linkPreview(meme);
  }

  /** With the newest comments, `getMemeComments` has the ones before them. */
  @Get(':id')
  @SkipThrottle()
  async getMeme(@Param('id', ParseIdPipe) id: number, @Visitor() visitor?: SessionUser) {
    return (await this.memeService.findOne(id, visitor)) ?? {};
  }

  @Get('likes/:id')
  @SkipThrottle()
  getTotalLikes(@Param('id', ParseIdPipe) id: number) {
    return this.memeService.totalLikes(id);
  }

  @Get('liked/:id')
  @SkipThrottle()
  getUserLike(@Param('id', ParseIdPipe) id: number, @Visitor() visitor?: SessionUser) {
    return this.memeService.likedMeme(id, visitor);
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @SkipThrottle()
  @Put('like/:id')
  likeMeme(@Param('id', ParseIdPipe) id: number, @UserId() userId: number) {
    return this.memeService.likeMeme(id, userId);
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @SkipThrottle()
  @Delete('like/:id')
  unlikeMeme(@Param('id', ParseIdPipe) id: number, @UserId() userId: number) {
    return this.memeService.unlikeMeme(id, userId);
  }

  @Throttle({ default: { limit: 60, ttl: seconds(60) } })
  @Get('comment/:id')
  async getMemeComments(
    @Param('id', ParseIdPipe) memeId: number,
    @Query('before', new ParseIdPipe({ optional: true })) before?: number
  ) {
    return { comments: await this.memeService.commentsBefore(memeId, before) };
  }

  @Get('comments/:id')
  @SkipThrottle()
  getTotalComments(@Param('id', ParseIdPipe) id: number) {
    return this.memeService.totalComments(id);
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Post('comment/:id')
  commentMeme(
    @Param('id', ParseIdPipe) memeId: number,
    @Body({ schema: CommentBody }) { comment }: { comment: string },
    @UserId() userId: number
  ) {
    return this.memeService.commentMeme({ text: comment, memeId, userId });
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN', 'MODERATOR'])
  @SkipThrottle()
  @Put('delete/:id')
  toggleComment(@Param('id', ParseIdPipe) commentId: number) {
    return this.memeService.toggleComment(commentId);
  }

  @UseGuards(SessionGuard)
  @Delete('delete/:id')
  deleteComment(@Param('id', ParseIdPipe) commentId: number, @UserId() userId: number) {
    return this.memeService.deleteComment(commentId, userId);
  }

  @UseGuards(SessionGuard)
  @Put('edit/:id')
  editComment(
    @Body({ schema: CommentBody }) { comment }: { comment: string },
    @Param('id', ParseIdPipe) commentId: number,
    @UserId() userId: number
  ) {
    return this.memeService.editComment(commentId, userId, comment);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN', 'MODERATOR'])
  @SkipThrottle()
  @Put('hide_meme')
  hideMeme(@Body('memeId', ParseIdPipe) memeId: number) {
    return this.memeService.setVisible(memeId, false);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN', 'MODERATOR'])
  @SkipThrottle()
  @Put('show_meme')
  showMeme(@Body('memeId', ParseIdPipe) memeId: number) {
    return this.memeService.setVisible(memeId, true);
  }

  @UseGuards(SessionGuard)
  @Post('report')
  async reportMeme(
    @Body({ schema: ReportBody }) { id: memeId, description }: { id: number; description: string },
    @UserId() reporterId: number
  ): Promise<{ message: string }> {
    await this.memeService.reportMeme({ description, memeId, reporterId });
    return { message: 'You successfully reported the meme.' };
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles(['ADMIN', 'MODERATOR'])
  @SkipThrottle()
  @Put('toggle/:id')
  toggleMeme(@Param('id', ParseIdPipe) memeId: number) {
    return this.memeService.toggleMeme(memeId);
  }
}
