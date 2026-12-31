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
  Session,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { MemeService } from './meme.service';
import { Comment, Meme, MemeResource, Prisma } from '@prisma/client';
import Joi from 'joi';
import { FileInterceptor } from '@nestjs/platform-express';
import { SessionGuard } from 'src/auth/guards/session.guard';
import { sessionUserId, whereSessionUser } from 'src/auth/session-user';
import { seconds, SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { PrismaService } from 'src/database/prisma.service';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserProfileData } from 'src/user/user.service';
import { FileNsfwDetector, MulterFileExt } from './pipes/file-nsfw-detector';
import { FileSizeExtValidator } from './pipes/file-size-ext';
import { ParseIdPipe } from 'src/pipes/parse-id.pipe';
import { body, id, MAX_ID, shortText, text } from 'src/validation';
import { linkPreview } from './link-preview';
import { withCounts } from './with-counts';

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
  constructor(
    private readonly memeService: MemeService,
    private readonly prisma: PrismaService
  ) {}

  @UseGuards(SessionGuard)
  // @Throttle(300, 10)
  @SkipThrottle()
  @UseInterceptors(FileInterceptor('file'))
  @Post('submit')
  async createMeme(
    @UploadedFile(new FileSizeExtValidator(), new FileNsfwDetector()) file: MulterFileExt,
    @Body({ schema: MemeBody }) { title, flagged }: { title: string; flagged: boolean },
    @Session() session: Record<string, any>
  ): Promise<any> {
    const authorId = await sessionUserId(this.prisma, session.passport.user);
    const fileName = randomUUID() + path.extname(file.originalname);
    getStorage()
      .bucket()
      .file(fileName)
      .save(file.buffer, { metadata: { metadata: { contentType: file.mimetype } } });
    return this.memeService.createMeme(
      {
        title,
        url: photoBaseUrl + fileName,
        resource: MemeResource.URL,
        authorId,
        flagged: flagged || file.flagged,
        active: flagged ? false : file.active,
      },
      {
        author: {
          select: { username: true },
        },
        flagged: true,
        authorId: true,
        id: true,
        title: true,
        url: true,
      }
    );
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @Put('remove/:id')
  async removeMeme(
    @Param('id', ParseIdPipe) memeId: number,
    @Session() session: Record<string, any>
  ) {
    const author = whereSessionUser(session.passport.user);
    return await this.memeService.removeMeme(memeId, author);
  }

  @Post('posts')
  @SkipThrottle()
  async getMemes(
    @Body({ schema: PageBody }) { cursor }: { cursor: number },
    @Session() session?: Record<string, any>
  ): Promise<any> {
    const queryOptions: Prisma.MemeFindManyArgs = {
      orderBy: {
        id: 'desc',
      },
      select: {
        author: {
          select: { username: true, photo: true },
        },
        active: true,
        authorId: true,
        id: true,
        title: true,
        url: true,
        createdAt: true,
        likes: {
          where: { user: whereSessionUser(session.passport?.user) },
          select: { userId: true },
        },
      },
      where: {
        active: { equals: true },
        flagged: { equals: false },
      },
    };

    // Not with `cursor`, which skips a post when the last one was hidden in the meantime
    if (cursor !== 0) queryOptions.where.id = { lt: cursor };
    const take = cursor === 0 ? 15 : 7;
    const memes = await this.memeService.posts({ take, ...queryOptions });
    return await withCounts(this.prisma, memes);
  }

  // Has to come before `:id`
  @Get('popular')
  @SkipThrottle()
  // Revalidate before reusing thumbnails: a post may have just been hidden.
  @Header('Cache-Control', 'no-cache')
  getPopularMemes(): Promise<any> {
    return this.memeService.popular(6);
  }

  /** For other sites, see nginx/kpoppop_web.conf */
  @Get(':id/preview')
  @SkipThrottle()
  @Header('Content-Type', 'text/html; charset=utf-8')
  async getLinkPreview(@Param('id', ParseIdPipe) id: number): Promise<string> {
    const meme = await this.memeService.post({
      where: { id, active: { equals: true }, flagged: { equals: false } },
      select: { id: true, title: true, url: true, author: { select: { username: true } } },
    });
    if (!meme) throw new NotFoundException('Post not found.');
    return linkPreview(meme as any);
  }

  @Get(':id')
  @SkipThrottle()
  async getMeme(
    @Param('id', ParseIdPipe) id: number,
    @Session() session?: Record<string, any>
  ): Promise<Meme | object> {
    const meme = await this.memeService.post({
      where: {
        id,
        active: { equals: true },
        flagged: { equals: false },
      },
      select: {
        author: {
          select: { id: true, username: true, photo: true },
        },
        id: true,
        title: true,
        url: true,
        createdAt: true,
        likes: {
          where: { user: whereSessionUser(session.passport?.user) },
          select: { id: true },
        },
        _count: {
          select: {
            comments: { where: { active: true } },
            likes: true,
          },
        },
        comments: {
          orderBy: {
            createdAt: 'desc',
          },
          select: {
            id: true,
            text: true,
            createdAt: true,
            updatedAt: true,
            edited: true,
            user: {
              select: {
                ...UserProfileData,
              },
            },
          },
          where: {
            active: { equals: true },
          },
        },
      },
    });
    if (meme === null) return {};
    return meme;
  }

  @Get('likes/:id')
  @SkipThrottle()
  getTotalLikes(@Param('id', ParseIdPipe) id: number): Promise<any> {
    return this.memeService.totalLikes({ where: { id } });
  }

  @Get('liked/:id')
  @SkipThrottle()
  async getUserLike(@Param('id', ParseIdPipe) id: number, @Session() session: Record<string, any>) {
    return this.memeService.likedMeme(id, session.passport?.user);
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @SkipThrottle()
  @Put('like/:id')
  async likeMeme(
    @Param('id', ParseIdPipe) id: number,
    @Session() session: Record<string, any>
  ): Promise<any> {
    const userId = await sessionUserId(this.prisma, session.passport.user);
    return this.memeService.likeMeme(id, userId);
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @SkipThrottle()
  @Delete('like/:id')
  async unlikeMeme(
    @Param('id', ParseIdPipe) id: number,
    @Session() session: Record<string, any>
  ): Promise<any> {
    const userId = await sessionUserId(this.prisma, session.passport.user);
    return this.memeService.unlikeMeme(id, userId);
  }

  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  // @SkipThrottle()
  @Get('comment/:id')
  async getMemeComments(@Param('id', ParseIdPipe) memeId: number): Promise<Comment[]> {
    const meme = await this.memeService.comments({
      where: { id: memeId },
      select: {
        comments: {
          orderBy: {
            createdAt: 'desc',
          },
          select: {
            id: true,
            text: true,
            createdAt: true,
            updatedAt: true,
            edited: true,
            user: {
              select: {
                ...UserProfileData,
              },
            },
          },
          where: {
            active: { equals: true },
          },
        },
      },
    });
    if (!meme) throw new NotFoundException('Post not found.');
    return meme;
  }

  @Get('comments/:id')
  @SkipThrottle()
  getTotalComments(@Param('id', ParseIdPipe) id: number): Promise<any> {
    return this.memeService.totalComments(id);
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Post('comment/:id')
  async commentMeme(
    @Param('id', ParseIdPipe) memeId: number,
    @Body({ schema: CommentBody }) { comment }: { comment: string },
    @Session() session: Record<string, any>
  ): Promise<any> {
    const userId = await sessionUserId(this.prisma, session.passport.user);
    return this.memeService.commentMeme({
      data: { text: comment, memeId, userId },
      select: {
        id: true,
        text: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            ...UserProfileData,
          },
        },
      },
    });
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('delete/:id')
  async toggleComment(@Param('id', ParseIdPipe) memeId: number): Promise<any> {
    return await this.memeService.toggleComment(memeId);
  }

  @UseGuards(SessionGuard)
  @Delete('delete/:id')
  async deleteComment(
    @Param('id', ParseIdPipe) commentId: number,
    @Session() session: Record<string, any>
  ): Promise<any> {
    const userId = await sessionUserId(this.prisma, session.passport.user);
    return this.memeService.deleteComment(commentId, userId);
  }

  @UseGuards(SessionGuard)
  @Put('edit/:id')
  async editComment(
    @Body({ schema: CommentBody }) { comment }: { comment: string },
    @Param('id', ParseIdPipe) commentId: number,
    @Session() session: Record<string, any>
  ): Promise<any> {
    const userId = await sessionUserId(this.prisma, session.passport.user);
    return this.memeService.editComment(commentId, userId, comment);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('hide_meme')
  async hideMeme(@Body('memeId', ParseIdPipe) memeId: number): Promise<any> {
    return this.memeService.updateMeme({
      where: { id: memeId },
      data: {
        active: false,
        flagged: true,
      },
    });
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('show_meme')
  async showMeme(@Body('memeId', ParseIdPipe) memeId: number): Promise<any> {
    return this.memeService.updateMeme({
      where: { id: memeId },
      data: {
        active: true,
        flagged: false,
      },
    });
  }

  @UseGuards(SessionGuard)
  @Post('report')
  async reportMeme(
    @Body({ schema: ReportBody }) { id: memeId, description }: { id: number; description: string },
    @Session() session: Record<string, any>
  ): Promise<{ message: string }> {
    const reporterId = await sessionUserId(this.prisma, session.passport.user);
    await this.memeService.reportMeme({ data: { description, memeId, reporterId } });
    return { message: 'You successfully reported the meme.' };
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('toggle/:id')
  async toggleMeme(@Param('id', ParseIdPipe) memeId: number): Promise<any> {
    return await this.memeService.toggleMeme(memeId);
  }
}
