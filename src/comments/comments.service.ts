import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service.js';
import type {
    CommentResponseDto,
    CreateCommentRequestDto,
} from './dto/comment.dto.js';

@Injectable()
export class CommentsService {

    constructor(private readonly db: DbService) { }


    private parseId(rawId: bigint | number | string, label = 'id'): bigint {
        if (typeof rawId === 'bigint') {
            if (rawId < 0n) {
                throw new BadRequestException(`Invalid ${label}: ${rawId}`);
            }
            return rawId;
        }

        const normalized = String(rawId).trim();
        if (!/^\d+$/.test(normalized)) {
            throw new BadRequestException(`Invalid ${label}: ${rawId}`);
        }
        return BigInt(normalized);
    }

    private toIdOutput(id: bigint | number | string): string | number {
        return typeof id === 'bigint' ? id.toString() : id;
    }

    private toResponse(comment: any): CommentResponseDto {
        return {
            id: this.toIdOutput(comment.id),
            content: comment.content,
            username: comment.user?.username ?? 'Anonymous',
            userProfilePictureUrl: comment.user?.profilePictureUrl ?? null,
            createdAt: comment.createdAt,
        };
    }



    private async findUserByUsernameOrEmail(principal: string) {
        const normalized = principal?.trim();
        if (!normalized) {
            throw new NotFoundException('User not found');
        }

        const user = await this.db.user.findFirst({
            where: {
                OR: [
                    { email: { equals: normalized, mode: 'insensitive' } },
                    { username: { equals: normalized, mode: 'insensitive' } },
                ],
            },
        });

        if (!user) {
            throw new NotFoundException(`User not found: ${principal}`);
        }
        return user;
    }


    private isAdmin(user: any): boolean {
        if (user?.role === 'ADMIN') return true;
        if (Array.isArray(user?.roles)) {
            return user.roles.some(
                (r: unknown) => r === 'ADMIN' || (r as { name?: string })?.name === 'ADMIN',
            );
        }
        return false;
    }

    async getArticleComments(articleIdParam: string): Promise<CommentResponseDto[]> {
        const articleId = this.parseId(articleIdParam, 'articleId');

        const article = await this.db.article.findUnique({
            where: { id: articleId },
            select: { id: true },
        });
        if (!article) {
            throw new NotFoundException(`Article not found with ID: ${articleIdParam}`);
        }

        const comments = await this.db.comment.findMany({
            where: {
                articleId,
                status: 'APPROVED',
            },
            orderBy: { createdAt: 'desc' },
            include: { user: true },
        });

        return comments.map((c: any) => this.toResponse(c));
    }


    async addComment(
        articleIdParam: string,
        request: CreateCommentRequestDto,
        principal: string,
    ): Promise<CommentResponseDto> {
        const articleId = this.parseId(articleIdParam, 'articleId');

        const article = await this.db.article.findUnique({
            where: { id: articleId },
            select: { id: true },
        });
        if (!article) {
            throw new NotFoundException(`Article not found with ID: ${articleIdParam}`);
        }

        const user = await this.findUserByUsernameOrEmail(principal);

        const saved = await this.db.comment.create({
            data: {
                content: request.content.trim(),
                articleId,
                userId: user.id,
                status: 'APPROVED',
            },
            include: { user: true },
        });

        return this.toResponse(saved);
    }


    async deleteComment(commentIdParam: string, principal: string): Promise<void> {
        const commentId = this.parseId(commentIdParam, 'commentId');

        const comment = await this.db.comment.findUnique({
            where: { id: commentId },
            include: { user: true },
        });
        if (!comment) {
            throw new NotFoundException(`Comment not found with ID: ${commentIdParam}`);
        }

        const currentUser = await this.findUserByUsernameOrEmail(principal);
        const isAdmin = this.isAdmin(currentUser);
        const isOwner = String(comment.userId ?? comment.user?.id) === String(currentUser.id);

        if (!isAdmin && !isOwner) {
            throw new ForbiddenException('You are not authorized to delete this comment.');
        }

        await this.db.comment.delete({ where: { id: commentId } });
    }

}
