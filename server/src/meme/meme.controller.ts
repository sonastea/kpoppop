import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Res,
  Session,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { Response } from 'express';
import { MemeService } from './meme.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { SessionGuard } from 'src/auth/guards/session.guard';
import { findSessionUserId } from 'src/auth/session-user';
import { seconds, SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { PrismaService } from 'src/database/prisma.service';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { FileNsfwDetector, MulterFileExt } from './pipes/file-nsfw-detector';
import { FileSizeExtValidator } from './pipes/file-size-ext';
import { linkPreview } from './link-preview';

const photoBaseUrl = 'https://ik.imagekit.io/qxhlbjhesx/';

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
    @Body() body: { title: string; url?: string; files?: FileList; flagged: boolean },
    @Session() session: Record<string, any>,
    @Res() res: Response
  ): Promise<any> {
    // Only pick these, the body could contain any other field of a meme
    const { title, url, flagged } = body;
    if (url === undefined) throw new Error('Needs a URL, which can be empty.');
    const authorId = await findSessionUserId(this.prisma, session.passport.user);
    const data: any = { title, url, flagged, authorId, resource: 'URL' };

    // Parse flagged into a boolean
    if (data.flagged === 'true') {
      data.flagged = true;
      data.active = false;
    } else {
      data.flagged = file.flagged;
      data.active = file.active;
    }

    if (file) {
      const uuid = randomUUID();
      const fileName = uuid + path.extname(file.originalname);
      const url = photoBaseUrl + fileName;

      getStorage()
        .bucket()
        .file(fileName)
        .save(file.buffer, {
          metadata: {
            metadata: {
              contentType: file.mimetype,
            },
          },
        });
      data.url = url;
    }

    const meme = await this.memeService.createMeme(data);

    if (meme) {
      return res.status(201).json(meme);
    }

    return res.status(502);
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @Put('remove/:id')
  async removeMeme(@Param('id') memeId: string, @Session() session: Record<string, any>) {
    return await this.memeService.removeMeme(parseInt(memeId), session.passport.user);
  }

  @Post('posts')
  @SkipThrottle()
  async getMemes(
    @Body() body: { cursor: number },
    @Session() session?: Record<string, any>
  ): Promise<any> {
    const cursor = typeof body.cursor === 'number' ? Math.trunc(body.cursor) : body.cursor;
    if (cursor === null) throw new TypeError('The cursor has to be a number.');
    const page = cursor === 0 ? { take: 15 } : { before: cursor, take: 7 };
    return await this.memeService.posts({ ...page, sessionUser: session?.passport?.user });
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
  async getLinkPreview(@Param('id', ParseIntPipe) id: number): Promise<string> {
    const meme = await this.memeService.preview(id);
    if (!meme) throw new NotFoundException('Post not found.');
    return linkPreview(meme);
  }

  @Get(':id')
  @SkipThrottle()
  async getMeme(
    @Param('id') id: string,
    @Session() session?: Record<string, any>
  ): Promise<object> {
    return (await this.memeService.post(parseInt(id), session?.passport?.user)) ?? {};
  }

  @Get('likes/:id')
  @SkipThrottle()
  getTotalLikes(@Param('id') id: string): Promise<any> {
    return this.memeService.totalLikes(parseInt(id));
  }

  @Get('liked/:id')
  @SkipThrottle()
  async getUserLike(@Param('id') id: string, @Session() session: Record<string, any>) {
    return await this.memeService.likedMeme(parseInt(id), session.passport?.user);
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @SkipThrottle()
  @Put('like/:id')
  async likeMeme(@Param('id') id: string, @Session() session: Record<string, any>): Promise<any> {
    const userId = await findSessionUserId(this.prisma, session.passport.user);
    return await this.memeService.likeMeme(parseInt(id), userId);
  }

  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  @SkipThrottle()
  @Delete('like/:id')
  async unlikeMeme(@Param('id') id: string, @Session() session: Record<string, any>): Promise<any> {
    const userId = await findSessionUserId(this.prisma, session.passport.user);
    return await this.memeService.unlikeMeme(parseInt(id), userId);
  }

  @Throttle({ default: { limit: 15, ttl: seconds(60) } })
  // @SkipThrottle()
  @Get('comment/:id')
  async getMemeComments(@Param('id') memeId: string): Promise<any> {
    return await this.memeService.comments(parseInt(memeId));
  }

  @Get('comments/:id')
  @SkipThrottle()
  getTotalComments(@Param('id') id: string): Promise<any> {
    return this.memeService.totalComments(parseInt(id));
  }

  @UseGuards(SessionGuard)
  @SkipThrottle()
  @Post('comment/:id')
  async commentMeme(
    @Param('id') memeId: string,
    @Body() body: { comment: string },
    @Session() session: Record<string, any>
  ): Promise<any> {
    return await this.memeService.commentMeme({
      text: body.comment,
      memeId: parseInt(memeId),
      userId: await findSessionUserId(this.prisma, session.passport.user),
    });
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('delete/:id')
  async toggleComment(@Param('id') memeId: string): Promise<any> {
    return await this.memeService.toggleComment(parseInt(memeId));
  }

  @UseGuards(SessionGuard)
  @Delete('delete/:id')
  async deleteComment(
    @Param('id') commentId: string,
    @Session() session: Record<string, any>
  ): Promise<any> {
    const userId = await findSessionUserId(this.prisma, session.passport.user);
    return await this.memeService.deleteComment(parseInt(commentId), userId);
  }

  @UseGuards(SessionGuard)
  @Put('edit/:id')
  async editComment(
    @Body() body: { comment: string },
    @Param('id') commentId: string,
    @Session() session: Record<string, any>
  ): Promise<any> {
    const userId = await findSessionUserId(this.prisma, session.passport.user);
    return await this.memeService.editComment(parseInt(commentId), userId, body.comment);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('hide_meme')
  async hideMeme(@Res() res: Response, @Body() data: { memeId: string }): Promise<any> {
    const meme = await this.memeService.updateMeme(parseInt(data.memeId), {
      active: false,
      flagged: true,
    });
    res.json(meme);
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('show_meme')
  async showMeme(@Res() res: Response, @Body() data: { memeId: string }): Promise<any> {
    const meme = await this.memeService.updateMeme(parseInt(data.memeId), {
      active: true,
      flagged: false,
    });
    res.json(meme);
  }

  @UseGuards(SessionGuard)
  @Post('report')
  async reportComment(
    @Res() res: Response,
    @Body() body: { id: number; description: string },
    @Session() session: Record<string, any>
  ): Promise<any> {
    const { id: memeId, description } = body;

    const reported = await this.memeService.reportMeme({
      description,
      memeId,
      reporterId: await findSessionUserId(this.prisma, session.passport.user),
    });

    if (reported.id) {
      res.json({ message: `You successfully reported the meme.` });
    } else {
      res.status(400).json({ message: 'Error processing your report' });
    }
  }

  @UseGuards(SessionGuard, RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @SkipThrottle()
  @Put('toggle/:id')
  async toggleMeme(@Param('id') memeId: string): Promise<any> {
    return await this.memeService.toggleMeme(parseInt(memeId));
  }
}
