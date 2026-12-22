import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service.js';
import type { CreateNotificationInput, NotificationResponseDto } from './dto/notification.dto.js';

@Injectable()
export class NotificationsService {
    private readonly logger = new Logger(NotificationsService.name);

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

    private toResponse(notification: {
        id: bigint | number | string;
        userId: bigint | number | string;
        title: string;
        message: string;
        targetUrl: string | null;
        isRead: boolean;
        createdAt: Date | string;
    }): NotificationResponseDto {
        return {
            id: this.toIdOutput(notification.id),
            recipientId: this.toIdOutput(notification.userId),
            title: notification.title,
            message: notification.message,
            targetUrl: notification.targetUrl ?? null,
            isRead: Boolean(notification.isRead),
            createdAt: notification.createdAt,
        };
    }

    private async resolveUser(usernameOrEmail: string) {
        const normalized = usernameOrEmail?.trim();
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
            select: { id: true },
        });

        if (!user) {
            throw new NotFoundException(`User not found: ${usernameOrEmail}`);
        }

        return user;
    }

    async getUserNotifications(
        usernameOrEmail: string,
    ): Promise<NotificationResponseDto[]> {
        const user = await this.resolveUser(usernameOrEmail);

        const notifications = await this.db.notification.findMany({
            where: { userId: user.id },
            orderBy: { createdAt: 'desc' },
        });

        return notifications.map((n) => this.toResponse(n));
    }

    async getUnreadCount(usernameOrEmail: string): Promise<number> {
        const user = await this.resolveUser(usernameOrEmail);

        return this.db.notification.count({
            where: {
                userId: user.id,
                isRead: false,
            },
        });
    }

    async markAsRead(idParam: string, usernameOrEmail: string): Promise<void> {
        const user = await this.resolveUser(usernameOrEmail);
        const id = this.parseId(idParam, 'notificationId');

        const notification = await this.db.notification.findUnique({
            where: { id },
        });

        if (!notification) {
            throw new NotFoundException('Notification not found');
        }

        if (notification.userId !== user.id) {
            throw new ForbiddenException(
                'You are not authorized to update this notification.',
            );
        }

        await this.db.notification.update({
            where: { id },
            data: { isRead: true },
        });
    }

    async createNotification(
        input: CreateNotificationInput,
    ): Promise<NotificationResponseDto> {
        const userId = this.parseId(input.recipientId, 'recipientId');

        const created = await this.db.notification.create({
            data: {
                userId,
                title: input.title,
                message: input.message,
                targetUrl: input.targetUrl ?? null,
                isRead: false,
            },
        });

        return this.toResponse(created);
    }

    async createBulkNotifications(
        inputs: CreateNotificationInput[],
    ): Promise<number> {
        if (inputs.length === 0) return 0;

        const deduped = Array.from(
            new Map(
                inputs.map((input) => {
                    const userId = this.parseId(input.recipientId, 'recipientId');
                    return [
                        userId.toString(),
                        {
                            userId,
                            title: input.title,
                            message: input.message,
                            targetUrl: input.targetUrl ?? null,
                            isRead: false,
                        },
                    ];
                }),
            ).values(),
        );

        const result = await this.db.notification.createMany({
            data: deduped,
            skipDuplicates: true,
        });

        this.logger.log(
            `Created ${result.count} notifications (requested ${inputs.length})`,
        );
        return result.count;
    }
}
