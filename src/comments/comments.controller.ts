import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Public, Roles } from '../auth/auth-guard.js';
import { CommentsService } from './comments.service.js';
import { CreateCommentRequestDto } from './dto/comment.dto.js';



@Controller('comments/:articleId')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) { }



  private extractPrincipal(req: {
    user?: { email?: string; sub?: string; username?: string };
  }): string {
    const principal = req.user?.email ?? req.user?.sub ?? req.user?.username;
    if (!principal) {
      throw new UnauthorizedException('Authenticated user not found');
    }
    return principal;
  }


  @Public()
  @Get()
  async getComments(@Param('articleId') articleId: string) {
    const comments = await this.commentsService.getArticleComments(articleId);
    return {
      status: 200,
      message: 'Comments retrieved successfully',
      data: comments,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async addComment(
    @Param('articleId') articleId: string,
    @Body() request: CreateCommentRequestDto,
    @Req() req: any,
  ) {
    const created = await this.commentsService.addComment(
      articleId,
      request,
      this.extractPrincipal(req),
    );
    return {
      status: 201,
      message: 'Comment added successfully',
      data: created,
    };
  }


  @Delete(':commentId')
  async deleteComment(
    @Param('articleId') _articleId: string,
    @Param('commentId') commentId: string,
    @Req() req: any,
  ) {
    await this.commentsService.deleteComment(
      commentId,
      this.extractPrincipal(req),
    );
    return {
      status: 200,
      message: 'Comment deleted successfully',
      data: null,
    };
  }

}
