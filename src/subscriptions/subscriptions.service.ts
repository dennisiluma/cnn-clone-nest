import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service.js';
import type {
    SubscribeRequestDto,
    SubscriptionResponseDto,
} from './dto/subscription.dto.js';


@Injectable()
export class SubscriptionsService {
    constructor(private readonly db: DbService) { }


 
    private toIdOutput(id: bigint | number | string): string | number {
        return typeof id === 'bigint' ? id.toString() : id;
    }

    private toResponse(sub: any): SubscriptionResponseDto {
        return {
            id: this.toIdOutput(sub.id),
            email: sub.email,
            active: Boolean(sub.active),
            createdAt: sub.createdAt,
        };
    }

    async subscribe(request: SubscribeRequestDto): Promise<SubscriptionResponseDto> {
        const email = request.email.trim().toLowerCase();

        const existing = await this.db.subscription.findFirst({
            where: { email: { equals: email, mode: 'insensitive' } },
        });

        if (existing) {
            if (existing.active) {
                throw new BadRequestException(
                    'This email is already subscribed to CNN News Alerts.',
                );
            }

            const reactivated = await this.db.subscription.update({
                where: { id: existing.id },
                data: { active: true },
            });

            return this.toResponse(reactivated);
        }

        const created = await this.db.subscription.create({
            data: {
                email,
                active: true,
            },
        });

        return this.toResponse(created);
    }

    async unsubscribe(emailParam: string): Promise<void> {
        const normalized = emailParam?.trim().toLowerCase();
        if (!normalized) {
            throw new BadRequestException('Email is required');
        }

        const existing = await this.db.subscription.findFirst({
            where: { email: { equals: normalized, mode: 'insensitive' } },
        });

        if (!existing) {
            throw new NotFoundException(
                `Subscription not found for email: ${emailParam}`,
            );
        }

        await this.db.subscription.update({
            where: { id: existing.id },
            data: { active: false },
        });
    }

    async getAllActiveSubscribers(): Promise<SubscriptionResponseDto[]> {
        const rows = await this.db.subscription.findMany({
            where: { active: true },
            orderBy: { createdAt: 'desc' },
        });

        return rows.map((row: any) => this.toResponse(row));
    }
}
