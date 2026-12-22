import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DbService } from '../db/db.service.js';
import { AwsService } from '../aws/aws.service.js';
import type {
    ChangePasswordRequestDto,
    UserResponseDto,
    UploadedProfileFile,
} from './dto/user.dto.js';

import type { Role } from '../generated/prisma/client.js';




@Injectable()
export class UsersService {

    private readonly logger = new Logger(UsersService.name);

    constructor(
        private readonly db: DbService,
        private readonly s3Service: AwsService,
    ) { }

    private toIdOutput(id: bigint | number | string): string | number {
        return typeof id === 'bigint' ? id.toString() : id;
    }

    private extractRoles(user: any): string[] {
        if (Array.isArray(user?.roles)) {
            return user.roles
                .map((r: unknown) =>
                    typeof r === 'string'
                        ? r
                        : (r as { role?: string; name?: string })?.role ??
                        (r as { name?: string })?.name ??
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

    private toResponse(user: any): UserResponseDto {
        return {
            id: this.toIdOutput(user.id),
            username: user.username,
            email: user.email,
            profilePictureUrl: user.profilePictureUrl ?? null,
            provider:
                typeof user.provider === 'string'
                    ? user.provider
                    : String(user.provider ?? 'LOCAL'),
            roles: this.extractRoles(user),
        };
    }

    private async findUserByUsernameOrEmail(principal: string) {
        const normalized = principal?.trim();
        if (!normalized) {
            throw new BadRequestException('User not found');
        }

        const user = await this.db.user.findFirst({
            where: {
                OR: [
                    { email: { equals: normalized, mode: 'insensitive' } },
                    { username: { equals: normalized, mode: 'insensitive' } },
                ],
            },
            include: { roles: true } as Record<string, boolean>,
        });

        if (!user) {
            throw new NotFoundException(`User not found: ${principal}`);
        }
        return user;
    }

    async getUserAccountProfile(principal: string): Promise<UserResponseDto> {
        const user = await this.findUserByUsernameOrEmail(principal);
        return this.toResponse(user);
    }

    async uploadProfilePicture(
        principal: string,
        file: UploadedProfileFile,
    ): Promise<string> {
        this.logger.log(`Username is: ${principal}`);
        const user = await this.findUserByUsernameOrEmail(principal);

        const s3 = this.s3Service as unknown as {
            uploadProfilePicture?: (f: UploadedProfileFile, u: string) => Promise<string>;
            uploadFile?: (f: UploadedProfileFile, folder: string) => Promise<string>;
        };
        const fileUrl =
            typeof s3.uploadProfilePicture === 'function'
                ? await s3.uploadProfilePicture(file, user.username ?? principal)
                : await s3.uploadFile!(file, 'profiles');

        await this.db.user.update({
            where: { id: user.id },
            data: { profilePictureUrl: fileUrl },
        });

        return fileUrl;
    }


    async changePassword(
        principal: string,
        request: ChangePasswordRequestDto,
    ): Promise<void> {
        const user = await this.findUserByUsernameOrEmail(principal);

        if (!user.password || String(user.password).trim().length === 0) {
            throw new BadRequestException(
                'Password updates are not available for accounts created via social/OAuth login.',
            );
        }

        const matches = await bcrypt.compare(request.oldPassword, user.password);
        if (!matches) {
            throw new BadRequestException('Incorrect old password.');
        }

        const hashedPassword = await bcrypt.hash(request.newPassword, 10);
        await this.db.user.update({
            where: { id: user.id },
            data: { password: hashedPassword },
        });

        this.logger.log(`Password successfully changed for user: ${user.username}`);
    }






    // --- ADMIN METHODS ---

    async addRoleToUser(identifier: string, role: Role): Promise<UserResponseDto> {
        const user = await this.findUserByUsernameOrEmail(identifier);
        const currentRoles = new Set(this.extractRoles(user));
        currentRoles.add(role);

        const updated = await this.syncUserRoles(user.id, Array.from(currentRoles) as Role[]);
        return this.toResponse(updated);
    }

    async removeRoleFromUser(identifier: string, role: Role): Promise<UserResponseDto> {
        const user = await this.findUserByUsernameOrEmail(identifier);
        const currentRoles = new Set(this.extractRoles(user));

        if (role === 'USER' && currentRoles.size === 1 && currentRoles.has('USER')) {
            throw new ConflictException('Cannot remove the base USER role.');
        }

        currentRoles.delete(role);
        const updated = await this.syncUserRoles(user.id, Array.from(currentRoles) as Role[]);
        return this.toResponse(updated);
    }

    async getAllUsersByRole(role?: Role): Promise<UserResponseDto[]> {
        const users = await this.db.user.findMany({
            orderBy: { createdAt: 'desc' },
            include: { roles: true } as Record<string, boolean>,
        });

        const mapped = users.map((u: any) => this.toResponse(u));
        if (!role) return mapped;

        return mapped.filter((u) => u.roles.includes(role));
    }

    private async syncUserRoles(userId: bigint, roles: Role[]) {
        const prismaAny = this.db as any;
        if (prismaAny.userRole) {
            return this.db.$transaction(async (tx) => {
                const txAny = tx as any;
                await txAny.userRole.deleteMany({ where: { userId } });
                if (roles.length > 0) {
                    await txAny.userRole.createMany({
                        data: roles.map((role) => ({ userId, role })),
                    });
                }
                return tx.user.findUniqueOrThrow({
                    where: { id: userId },
                    include: { roles: true } as Record<string, boolean>,
                });
            });
        }

        return this.db.user.update({
            where: { id: userId },
            data: { roles } as Record<string, unknown>,
            include: { roles: true } as Record<string, boolean>,
        });
    }
}

