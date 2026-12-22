import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { DbService } from '../db/db.service.js';
import { MailService } from '../mail/mail.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AwsService } from '../aws/aws.service.js';
import type {
    ArticleResponseDto,
    ArticleSliceResponse,
    CreateArticleRequestDto,
    UpdateArticleRequestDto,
    UploadedArticleFile,
} from './dto/article.dto.js';




@Injectable()
export class ArticlesService {

    private readonly logger = new Logger(ArticlesService.name);

    constructor(
        private readonly db: DbService,
        private readonly s3Service: AwsService,
        private readonly mailService: MailService,
        private readonly config: ConfigService,
        private readonly notificationsService: NotificationsService,
    ) { }


    private parseId(rawId: string | number, label = 'id'): bigint {
        const normalized = String(rawId).trim();
        if (!/^\d+$/.test(normalized)) {
            throw new BadRequestException(`Invalid ${label}: ${rawId}`);
        }
        return BigInt(normalized);
    }

    private toIdOutput(id: bigint | number | string): string | number {
        return typeof id === 'bigint' ? id.toString() : id;
    }

    private toResponse(article: any): ArticleResponseDto {
        return {
            id: this.toIdOutput(article.id),
            title: article.title,
            slug: article.slug,
            content: article.content,
            coverImageUrl: article.coverImageUrl ?? null,
            status: article.status,
            authorUsername: article.author?.username ?? null,
            authorImageUrl: article.author?.profilePictureUrl ?? null,
            categoryId: article.category ? this.toIdOutput(article.category.id) : null,
            categoryName: article.category?.name ?? null,
            publishedAt: article.publishedAt ?? null,
            createdAt: article.createdAt,
            updatedAt: article.updatedAt,
        };
    }

    private async findUserByUsernameOrEmail(principal: string) {
        const user = await this.db.user.findFirst({
            where: {
                OR: [
                    { email: { equals: principal, mode: 'insensitive' } },
                    { username: { equals: principal, mode: 'insensitive' } },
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

    private async assertOwnerOrAdmin(article: any, principal: string) {
        const currentUser = await this.findUserByUsernameOrEmail(principal);
        const isAdmin = this.isAdmin(currentUser);
        const isOwner = String(article.authorId ?? article.author?.id) === String(currentUser.id);
        return { currentUser, isAdmin, isOwner };
    }
    private async uploadCoverIfPresent(
        file: UploadedArticleFile | undefined,
        principal: string,
    ): Promise<string | null> {
        if (!file || !file.buffer || file.size === 0) {
            return null;
        }
        const s3 = this.s3Service as unknown as {
            uploadArticleImage?: (f: UploadedArticleFile, u: string) => Promise<string>;
            uploadFile?: (f: UploadedArticleFile, folder: string) => Promise<string>;
        };
        if (typeof s3.uploadArticleImage === 'function') {
            return s3.uploadArticleImage(file, principal);
        }
        if (typeof s3.uploadFile === 'function') {
            return s3.uploadFile(file, 'articles');
        }
        throw new Error('S3Service upload method not found');
    }

    private generateBaseSlug(title: string): string {
        return title
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, '')
            .trim()
            .replace(/\s+/g, '-');
    }

    private async generateUniqueSlug(title: string): Promise<string> {
        const baseSlug = this.generateBaseSlug(title);
        let slug = baseSlug;
        let attempt = 0;

        while (
            await this.db.article.findFirst({ where: { slug }, select: { id: true } })
        ) {
            const suffix = randomUUID().replace(/-/g, '').slice(0, 4);
            slug = `${baseSlug}-${suffix}`;
            attempt += 1;
            if (attempt > 5) {
                slug = `${baseSlug}-${Date.now()}`;
                break;
            }
        }
        return slug;
    }


    async createArticle(
        request: CreateArticleRequestDto,
        coverImage: UploadedArticleFile | undefined,
        principal: string,
    ): Promise<ArticleResponseDto> {
        this.logger.log('inside createArticle');

        const author = await this.findUserByUsernameOrEmail(principal);
        const slug = await this.generateUniqueSlug(request.title);
        this.logger.log(`article slug is: ${slug}`);

        const coverImageUrl = await this.uploadCoverIfPresent(coverImage, principal);

        const categoryId = this.parseId(request.categoryId, 'categoryId');
        const category = await this.db.category.findUnique({ where: { id: categoryId } });
        if (!category) {
            throw new NotFoundException(`Category not found with ID: ${request.categoryId}`);
        }

        const saved = await this.db.article.create({
            data: {
                title: request.title,
                slug,
                content: request.content,
                coverImageUrl,
                status: 'DRAFT',
                authorId: author.id,
                categoryId: category.id,
            },
            include: { author: true, category: true },
        });

        void this.notifyAdminsOfSubmissionAsync(saved, author.username ?? principal);

        return this.toResponse(saved);
    }



    async updateArticle(
        articleIdParam: string,
        request: UpdateArticleRequestDto,
        coverImage: UploadedArticleFile | undefined,
        principal: string,
    ): Promise<ArticleResponseDto> {
        const articleId = this.parseId(articleIdParam, 'articleId');
        const article = await this.db.article.findUnique({
            where: { id: articleId },
            include: { author: true, category: true },
        });
        if (!article) {
            throw new NotFoundException(`Article not found: ${articleIdParam}`);
        }

        const { isAdmin, isOwner } = await this.assertOwnerOrAdmin(article, principal);
        if (!isAdmin && !isOwner) {
            throw new ForbiddenException('You are not authorized to edit this article.');
        }

        const data: Record<string, unknown> = {};

        if (request.title && request.title.trim().length > 0) {
            data.title = request.title;
        }
        if (request.content && request.content.trim().length > 0) {
            data.content = request.content;
        }

        const newCoverUrl = await this.uploadCoverIfPresent(coverImage, principal);
        if (newCoverUrl) {
            data.coverImageUrl = newCoverUrl;
        }

        if (request.categoryId !== undefined && request.categoryId !== null && String(request.categoryId).trim() !== '') {
            const categoryId = this.parseId(request.categoryId, 'categoryId');
            const category = await this.db.category.findUnique({ where: { id: categoryId } });
            if (!category) {
                throw new NotFoundException(`Category not found with ID: ${request.categoryId}`);
            }
            data.categoryId = category.id;
        }

        const updated = await this.db.article.update({
            where: { id: articleId },
            data,
            include: { author: true, category: true },
        });

        return this.toResponse(updated);
    }



    async approveAndPublishArticle(articleIdParam: string): Promise<ArticleResponseDto> {
        const articleId = this.parseId(articleIdParam, 'articleId');
        const existing = await this.db.article.findUnique({ where: { id: articleId } });
        if (!existing) {
            throw new NotFoundException(`Article not found: ${articleIdParam}`);
        }

        const published = await this.db.article.update({
            where: { id: articleId },
            data: {
                status: 'PUBLISHED',
                publishedAt: new Date(),
            },
            include: { author: true, category: true },
        });

        await this.createInAppNotificationsForSubscribers(published);

        return this.toResponse(published);
    }



    async deleteArticle(articleIdParam: string, principal: string): Promise<void> {
        const articleId = this.parseId(articleIdParam, 'articleId');
        const article = await this.db.article.findUnique({
            where: { id: articleId },
            include: { author: true },
        });
        if (!article) {
            throw new NotFoundException(`Article not found: ${articleIdParam}`);
        }

        const { isAdmin, isOwner } = await this.assertOwnerOrAdmin(article, principal);
        if (!isAdmin && !isOwner) {
            throw new ForbiddenException('You are not authorized to delete this article.');
        }

        await this.db.article.delete({ where: { id: articleId } });
    }


    async getPendingArticles(): Promise<ArticleResponseDto[]> {
        const rows = await this.db.article.findMany({
            where: { status: 'DRAFT' },
            orderBy: { createdAt: 'desc' },
            include: { author: true, category: true },
        });
        return rows.map((row: any) => this.toResponse(row));
    }


    async getPublishedArticles(
        category: string | undefined,
        keyword: string | undefined,
        page: number,
        size: number,
    ): Promise<ArticleSliceResponse> {
        const safePage = Math.max(0, page);
        const safeSize = Math.max(1, size);

        const where: Record<string, unknown> = { status: 'PUBLISHED' };

        if (category && category.trim().length > 0) {
            where.category = {
                OR: [
                    { slug: { equals: category, mode: 'insensitive' } },
                    { name: { equals: category, mode: 'insensitive' } },
                ],
            };
        }

        if (keyword && keyword.trim().length > 0) {
            where.OR = [
                { title: { contains: keyword, mode: 'insensitive' } },
                { content: { contains: keyword, mode: 'insensitive' } },
            ];
        }

        const rows = await this.db.article.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: safePage * safeSize,
            take: safeSize + 1,
            include: { author: true, category: true },
        });

        const hasNext = rows.length > safeSize;
        const pageItems = hasNext ? rows.slice(0, safeSize) : rows;

        return {
            content: pageItems.map((row: any) => this.toResponse(row)),
            number: safePage,
            size: safeSize,
            hasNext,
            last: !hasNext,
        };
    }



    async getArticleBySlug(slug: string): Promise<ArticleResponseDto> {
        const article = await this.db.article.findUnique({
            where: { slug },
            include: { author: true, category: true },
        });

        if (!article) {
            throw new NotFoundException(`Article not found with slug: ${slug}`);
        }
        if (article.status !== 'PUBLISHED') {
            throw new NotFoundException('Article is not published yet.');
        }

        return this.toResponse(article);
    }


    async previewArticle(articleIdParam: string, principal: string): Promise<ArticleResponseDto> {
        const articleId = this.parseId(articleIdParam, 'articleId');
        const article = await this.db.article.findUnique({
            where: { id: articleId },
            include: { author: true, category: true },
        });
        if (!article) {
            throw new NotFoundException(`Article not found: ${articleIdParam}`);
        }

        const { isAdmin, isOwner } = await this.assertOwnerOrAdmin(article, principal);
        if (!isAdmin && !isOwner) {
            throw new ForbiddenException('You are not authorized to preview this draft article.');
        }

        return this.toResponse(article);
    }


    async getArticlesByAuthor(principal: string): Promise<ArticleResponseDto[]> {
        const rows = await this.db.article.findMany({
            where: {
                author: {
                    OR: [
                        { email: { equals: principal, mode: 'insensitive' } },
                        { username: { equals: principal, mode: 'insensitive' } },
                    ],
                },
            },
            orderBy: { createdAt: 'desc' },
            include: { author: true, category: true },
        });
        return rows.map((row: any) => this.toResponse(row));
    }



    private async createInAppNotificationsForSubscribers(article: any): Promise<void> {
        try {
            const subscribers = await this.db.subscription.findMany({
                where: { active: true },
                select: { email: true },
            });

            if (subscribers.length === 0) {
                this.logger.warn(
                    `No active subscribers found when publishing article ${article.id}`,
                );
                return;
            }

            const normalizedEmails = Array.from(
                new Set(
                    subscribers
                        .map((sub) => sub.email?.trim().toLowerCase())
                        .filter((email): email is string => Boolean(email)),
                ),
            );

            const recipients = await this.db.user.findMany({
                where: {
                    OR: normalizedEmails.flatMap((email) => [
                        { email: { equals: email, mode: 'insensitive' } },
                        { username: { equals: email, mode: 'insensitive' } },
                    ]),
                },
                select: { id: true },
            });

            const uniqueRecipientIds = Array.from(
                new Map(recipients.map((user) => [String(user.id), user.id])).values(),
            );

            if (uniqueRecipientIds.length === 0) {
                this.logger.warn(
                    `No User accounts matched ${normalizedEmails.length} active subscriber emails for article ${article.id}`,
                );
                return;
            }

            const createdCount = await this.notificationsService.createBulkNotifications(
                uniqueRecipientIds.map((userId) => ({
                    recipientId: userId,
                    title: 'Breaking News Published',
                    message: `Check out the newly published story: ${article.title}`,
                    targetUrl: `/articles/${article.slug}`,
                })),
            );

            this.logger.log(
                `Saved ${createdCount} notifications for published article ${article.id}`,
            );
        } catch (err) {
            this.logger.error(
                `Failed to create in-app notifications for subscribers: ${(err as Error).message}`,
                (err as Error).stack,
            );
        }
    }



    private async notifyAdminsOfSubmissionAsync(article: any, authorName: string): Promise<void> {
        const adminEmail = this.config.get<string>('ADMIN_EMAIL');
        const approvalUrl = this.config.get<string>('ADMIN_APPROVAL_URL') ?? '';

        if (!adminEmail) return;

        try {
            const mail = this.mailService as unknown as {
                sendHtmlEmail?: (
                    to: string,
                    subject: string,
                    template: string,
                    variables: Record<string, unknown>,
                ) => Promise<void>;
            };

            if (typeof mail.sendHtmlEmail === 'function') {
                await mail.sendHtmlEmail(
                    adminEmail,
                    `New Article Submission Pending Approval: ${article.title}`,
                    'article-submitted-admin',
                    {
                        adminName: 'Admin',
                        authorName,
                        articleTitle: article.title,
                        approvalUrl,
                    },
                );
            }
            this.logger.log(`Submission notification email sent successfully to admin: ${adminEmail}`);
        } catch (err) {
            this.logger.error(
                `Failed to send submission email to admin ${adminEmail}: ${(err as Error).message}`,
            );
        }
    }

}
