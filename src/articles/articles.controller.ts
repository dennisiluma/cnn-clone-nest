import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Public, Roles } from '../auth/auth-guard.js';
import { AwsService } from '../aws/aws.service.js';
import {
  ArticlesService,
} from './articles.service.js';
import {
  CreateArticleRequestDto,
  UpdateArticleRequestDto,
  UploadedArticleFile,
} from './dto/article.dto.js';


@Controller('articles')
export class ArticlesController {

  constructor(
    private readonly articlesService: ArticlesService,
    private readonly s3Service: AwsService,
  ) { }


  private extractPrincipal(req: {
    user?: { email?: string; sub?: string; username?: string };
  }): string {
    const principal = req.user?.email ?? req.user?.sub ?? req.user?.username;
    if (!principal) {
      throw new Error('Authenticated user not found');
    }
    return principal;
  }



  @Public()
  @Get()
  async getPublishedArticles(
    @Query('category') category?: string,
    @Query('keyword') keyword?: string,
    @Query('page') page = '0',
    @Query('size') size = '10',
  ) {
    const parsedPage = Number.isFinite(Number(page)) ? Number(page) : 0;
    const parsedSize = Number.isFinite(Number(size)) ? Number(size) : 10;

    const articles = await this.articlesService.getPublishedArticles(
      category,
      keyword,
      parsedPage,
      parsedSize,
    );

    return {
      status: 200,
      message: 'Articles retrieved successfully',
      data: articles,
    };
  }


  @Public()
  @Get('slug/:slug')
  async getArticleBySlug(@Param('slug') slug: string) {
    const article = await this.articlesService.getArticleBySlug(slug);
    return {
      status: 200,
      message: 'Article retrieved successfully',
      data: article,
    };
  }

  @Roles('AUTHOR', 'ADMIN')
  @Get('preview/:id')
  async previewArticle(@Param('id') id: string, @Req() req: any) {
    const article = await this.articlesService.previewArticle(
      id,
      this.extractPrincipal(req),
    );
    return {
      status: 200,
      message: 'Article preview retrieved successfully',
      data: article,
    };
  }


  @Roles('AUTHOR', 'ADMIN')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('coverImage'))
  async createArticle(
    @Body() request: CreateArticleRequestDto,
    @UploadedFile() coverImage: UploadedArticleFile | undefined,
    @Req() req: any,
  ) {
    const created = await this.articlesService.createArticle(
      request,
      coverImage,
      this.extractPrincipal(req),
    );
    return {
      status: 201,
      message: 'Article submitted for admin approval.',
      data: created,
    };
  }


  @Roles('AUTHOR')
  @Put(':id')
  @UseInterceptors(FileInterceptor('coverImage'))
  async updateArticle(
    @Param('id') id: string,
    @Body() request: UpdateArticleRequestDto,
    @UploadedFile() coverImage: UploadedArticleFile | undefined,
    @Req() req: any,
  ) {
    const updated = await this.articlesService.updateArticle(
      id,
      request,
      coverImage,
      this.extractPrincipal(req),
    );
    return {
      status: 200,
      message: 'Article updated successfully',
      data: updated,
    };
  }


  @Roles('AUTHOR', 'ADMIN')
  @Delete(':id')
  async deleteArticle(@Param('id') id: string, @Req() req: any) {
    await this.articlesService.deleteArticle(id, this.extractPrincipal(req));
    return {
      status: 200,
      message: 'Article deleted successfully',
      data: null,
    };
  }


  @Roles('ADMIN')
  @Put('approve/:id')
  async approveArticle(@Param('id') id: string) {
    const published = await this.articlesService.approveAndPublishArticle(id);
    return {
      status: 200,
      message: 'Article approved and published to CNN stream.',
      data: published,
    };
  }


  @Roles('AUTHOR', 'ADMIN')
  @Post('upload-inline-image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadInlineImage(
    @UploadedFile() file: UploadedArticleFile,
    @Req() req: any,
  ) {
    const principal = this.extractPrincipal(req);
    const s3 = this.s3Service as unknown as {
      uploadArticleImage?: (f: UploadedArticleFile, u: string) => Promise<string>;
      uploadFile?: (f: UploadedArticleFile, folder: string) => Promise<string>;
    };
    const imageUrl =
      typeof s3.uploadArticleImage === 'function'
        ? await s3.uploadArticleImage(file, principal)
        : await s3.uploadFile!(file, 'articles');

    return {
      status: 200,
      message: 'Inline image uploaded successfully',
      data: { url: imageUrl },
    };
  }



  @Roles('ADMIN')
  @Get('pending')
  async getPendingArticles() {
    const pendingArticles = await this.articlesService.getPendingArticles();
    return {
      status: 200,
      message: 'Pending articles retrieved successfully',
      data: pendingArticles,
    };
  }


  @Roles('AUTHOR', 'ADMIN')
  @Get('my-articles')
  async getMyArticles(@Req() req: any) {
    const myArticles = await this.articlesService.getArticlesByAuthor(
      this.extractPrincipal(req),
    );
    return {
      status: 200,
      message: 'Your articles retrieved successfully',
      data: myArticles,
    };
  }

}
