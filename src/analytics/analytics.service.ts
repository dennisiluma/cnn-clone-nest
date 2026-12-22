import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service.js';
import type { PlatformStatsResponseDto } from './dto/analytics.dto.js';

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const MS_PER_WEEK = MS_PER_DAY * 7;

function roundTwoDecimals(value: number): number {
    return Math.round(value * 100) / 100;
}

function monthsBetween(start: Date, end: Date): number {
    const yearDiff = end.getUTCFullYear() - start.getUTCFullYear();
    const monthDiff = end.getUTCMonth() - start.getUTCMonth();
    const dayAdjust = end.getUTCDate() < start.getUTCDate() ? -1 : 0;
    return Math.max(1, yearDiff * 12 + monthDiff + dayAdjust);
}

@Injectable()
export class AnalyticsService {
    constructor(private readonly db: DbService) { }

    private extractRoleNames(user: any): string[] {
        if (Array.isArray(user?.roles)) {
            return user.roles
                .map((r: unknown) =>
                    typeof r === 'string'
                        ? r
                        : (r as { name?: string; role?: string })?.name ??
                        (r as { role?: string })?.role ??
                        '',
                )
                .filter(Boolean)
                .map((r: string) => r.toUpperCase());
        }
        if (typeof user?.role === 'string') {
            return [user.role.toUpperCase()];
        }
        return [];
    }

    async getPlatformStatistics(): Promise<PlatformStatsResponseDto> {
        const [
            users,
            totalArticles,
            publishedArticles,
            draftArticles,
            categories,
            articleCountsByCategory,
            totalComments,
            totalSubscribers,
        ] = await Promise.all([
            this.db.user.findMany({
                select: {
                    createdAt: true,
                    roles: true,
                },
            }),
            this.db.article.count(),
            this.db.article.count({ where: { status: 'PUBLISHED' } }),
            this.db.article.count({ where: { status: 'DRAFT' } }),
            this.db.category.findMany({
                select: { id: true, name: true },
            }),
            this.db.article.groupBy({
                by: ['categoryId'],
                _count: { _all: true },
            }),
            this.db.comment.count(),
            this.db.subscription.count({ where: { active: true } }),
        ]);

        const userRows = users as Array<{ createdAt?: Date | string | null }>;
        const totalUsers = userRows.length;

        let totalAdmins = 0;
        let totalAuthors = 0;
        let totalRegularUsers = 0;

        for (const user of userRows) {
            const roles = this.extractRoleNames(user);
            if (roles.includes('ADMIN')) totalAdmins += 1;
            if (roles.includes('AUTHOR')) totalAuthors += 1;
            if (roles.includes('USER')) totalRegularUsers += 1;
        }

        const countByCategoryId = new Map<string, number>();
        for (const group of articleCountsByCategory as Array<{
            categoryId: bigint | number | string | null;
            _count: { _all: number };
        }>) {
            if (group.categoryId !== null && group.categoryId !== undefined) {
                countByCategoryId.set(String(group.categoryId), group._count._all);
            }
        }

        const articlesPerCategory: Record<string, number> = {};
        for (const category of categories) {
            articlesPerCategory[category.name] =
                countByCategoryId.get(String(category.id)) ?? 0;
        }

        let averageNewUsersPerDay = 0;
        let averageNewUsersPerWeek = 0;
        let averageNewUsersPerMonth = 0;

        if (totalUsers > 0) {
            const now = new Date();
            let oldestDate = now;

            for (const user of userRows) {
                if (!user.createdAt) continue;
                const parsed =
                    user.createdAt instanceof Date
                        ? user.createdAt
                        : new Date(user.createdAt);
                if (!Number.isNaN(parsed.getTime()) && parsed < oldestDate) {
                    oldestDate = parsed;
                }
            }

            const elapsedMs = Math.max(0, now.getTime() - oldestDate.getTime());
            const daysBetween = Math.max(1, Math.floor(elapsedMs / MS_PER_DAY));
            const weeksBetween = Math.max(1, Math.floor(elapsedMs / MS_PER_WEEK));
            const months = monthsBetween(oldestDate, now);

            averageNewUsersPerDay = roundTwoDecimals(totalUsers / daysBetween);
            averageNewUsersPerWeek = roundTwoDecimals(totalUsers / weeksBetween);
            averageNewUsersPerMonth = roundTwoDecimals(totalUsers / months);
        }

        return {
            totalUsers,
            totalAdmins,
            totalAuthors,
            totalRegularUsers,
            totalArticles,
            publishedArticles,
            draftArticles,
            totalCategories: categories.length,
            totalComments,
            totalSubscribers,
            articlesPerCategory,
            averageNewUsersPerDay,
            averageNewUsersPerWeek,
            averageNewUsersPerMonth,
        };
    }
}
