import {
    HttpStatus,
    Injectable,
    Logger,
    UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as crypto from 'node:crypto';
import { apiSuccess, type ApiResponse } from '../common/res/api-response.js';
import {
    BadRequestApiException,
    ResourceNotFoundException,
} from '../common/exceptions/exception.js';
import { DbService } from '../db/db.service.js';
import { JwtService } from '../jwt/jwt.service.js';
import { MailService } from '../mail/mail.service.js';
import { AuthProvider, Role, type User } from '../generated/prisma/client.js';
import type {
    AuthUserResponse,
    ForgotPasswordRequestDto,
    LoginRequestDto,
    LoginResponseDto,
    RegisterRequestDto,
    ResetPasswordRequestDto,
} from './dto/auth.dto.js';



const ALPHA_CAPS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

type UserWithRoles = User & { roles: Array<{ role: Role }> };


@Injectable()
export class AuthService {

    private readonly logger = new Logger(AuthService.name);

    private readonly frontendUrl =
        process.env.FRONTEND_URL ?? 'http://localhost:3000';

    constructor(
        private readonly db: DbService,
        private readonly jwtService: JwtService,
        private readonly mailService: MailService,
    ) { }


    async registerUser(
        request: RegisterRequestDto,
    ): Promise<ApiResponse<AuthUserResponse>> {

        const email = request.email.trim().toLowerCase();
        const username = request.username.trim();

        const existingEmail = await this.db.user.findUnique({
            where: { email },
            select: { id: true },
        });
        if (existingEmail) {
            throw new BadRequestApiException('Email is already taken!', 'EMAIL_TAKEN');
        }

        const existingUsername = await this.db.user.findUnique({
            where: { username },
            select: { id: true },
        });
        if (existingUsername) {
            throw new BadRequestApiException(
                'Username is already taken!',
                'USERNAME_TAKEN',
            );
        }

        const assignedRole = this.resolveRole(request.role);
        const passwordHash = await bcrypt.hash(request.password, 12);

        const savedUser = await this.db.user.create({
            data: {
                username,
                email,
                password: passwordHash,
                provider: AuthProvider.LOCAL,
                roles: {
                    create: [{ role: assignedRole }],
                },
            },
            include: { roles: true },
        });

        try {
            await this.mailService.sendWelcomeEmail(
                savedUser.email,
                savedUser.username?.trim() || savedUser.email,
            );
        } catch (error) {
            this.logger.error(
                `Failed to send welcome email: ${(error as Error).message}`,
            );
        }

        return apiSuccess(
            HttpStatus.CREATED,
            'User registered successfully. Welcome email sent!',
            this.toUserResponse(savedUser),
        );
    }


    async loginUser(
        request: LoginRequestDto,
    ): Promise<ApiResponse<LoginResponseDto>> {
        const identifier = request.emailOrUsername.trim();
        const user = await this.findUserByEmailOrUsername(identifier);

        if (!user || !user.password) {
            throw new UnauthorizedException('Invalid email/username or password');
        }

        const passwordMatches = await bcrypt.compare(request.password, user.password);
        if (!passwordMatches) {
            throw new UnauthorizedException('Invalid email/username or password');
        }

        const roleList = user.roles.map((r) => r.role);
        const primaryRole = this.pickPrimaryRole(roleList);

        const token = await this.jwtService.signToken({
            id: user.id.toString(),
            email: user.email,
            role: primaryRole,
        });

        return apiSuccess(HttpStatus.OK, 'Login successful', {
            token,
            user: this.toUserResponse(user),
        });

    }



    async forgotPassword(
        request: ForgotPasswordRequestDto,
    ): Promise<ApiResponse<null>> {
        const email = request.email.trim().toLowerCase();
        const user = await this.findUserByEmailOrUsername(email);
        if (!user) {
            throw new BadRequestApiException(
                'User with this email does not exist',
                'USER_NOT_FOUND',
            );
        }

        const code = this.generateUppercaseAlphaNumericCode(5);
        const expiryDate = new Date(Date.now() + 60 * 60 * 1000);

        await this.db.$transaction(async (tx) => {
            await tx.passwordResetToken.deleteMany({
                where: { email: user.email },
            });
            await tx.passwordResetToken.create({
                data: {
                    email: user.email,
                    code,
                    expiryDate,
                },
            });
        });

        const resetUrl = `${this.frontendUrl}/reset-password?code=${encodeURIComponent(code)}`;

        try {
            await this.mailService.sendForgotPasswordEmail(
                user.email,
                user.username?.trim() || user.email,
                code,
                resetUrl,
            );
        } catch (error) {
            throw new BadRequestApiException(
                `Failed to send password reset email: ${(error as Error).message}`,
                'MAIL_SEND_FAILED',
            );
        }

        return apiSuccess(
            HttpStatus.OK,
            'Password reset code sent to your email',
            null,
        );
    }


    async resetPassword(
        request: ResetPasswordRequestDto,
    ): Promise<ApiResponse<null>> {
        const normalizedCode = request.code.trim().toUpperCase();

        const tokenRecord = await this.db.passwordResetToken.findFirst({
            where: { code: normalizedCode },
            orderBy: { createdAt: 'desc' },
        });

        if (!tokenRecord) {
            throw new BadRequestApiException(
                'Invalid or expired reset code',
                'INVALID_RESET_CODE',
            );
        }

        if (tokenRecord.expiryDate.getTime() <= Date.now()) {
            await this.db.passwordResetToken.delete({
                where: { id: tokenRecord.id },
            });
            throw new BadRequestApiException(
                'Reset code has expired',
                'RESET_CODE_EXPIRED',
            );
        }

        const user = await this.db.user.findUnique({
            where: { email: tokenRecord.email },
        });
        if (!user) {
            throw new ResourceNotFoundException(
                'Associated user not found',
                'USER_NOT_FOUND',
            );
        }

        const passwordHash = await bcrypt.hash(request.newPassword, 12);

        await this.db.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: user.id },
                data: { password: passwordHash },
            });
            await tx.passwordResetToken.deleteMany({
                where: { email: user.email },
            });
        });

        try {
            await this.mailService.sendPasswordResetConfirmation(
                user.email,
                user.username?.trim() || user.email,
            );
        } catch (error) {
            this.logger.error(
                `Failed to send password reset success email: ${(error as Error).message}`,
            );
        }

        return apiSuccess(
            HttpStatus.OK,
            'Password has been successfully reset',
            null,
        );
    }


    private async findUserByEmailOrUsername(
        identifier: string,
    ): Promise<UserWithRoles | null> {
        const normalizedEmail = identifier.toLowerCase();
        const byEmail = await this.db.user.findUnique({
            where: { email: normalizedEmail },
            include: { roles: true },
        });
        if (byEmail) return byEmail;

        return this.db.user.findUnique({
            where: { username: identifier },
            include: { roles: true },
        });
    }

    private resolveRole(rawRole?: string): Role {
        if (!rawRole || rawRole.trim().length === 0) {
            return Role.USER;
        }

        const normalized = rawRole.trim().toUpperCase();
        if (
            normalized === Role.USER ||
            normalized === Role.AUTHOR ||
            normalized === Role.ADMIN
        ) {
            return normalized;
        }

        throw new BadRequestApiException(
            'Invalid role provided. Allowed roles: USER, AUTHOR, ADMIN',
            'INVALID_ROLE',
        );
    }

    private pickPrimaryRole(roles: Role[]): Role {
        if (roles.includes(Role.ADMIN)) return Role.ADMIN;
        if (roles.includes(Role.AUTHOR)) return Role.AUTHOR;
        return Role.USER;
    }

    private generateUppercaseAlphaNumericCode(length: number): string {
        const bytes = crypto.randomBytes(length);
        let result = '';
        for (let i = 0; i < length; i++) {
            result += ALPHA_CAPS[bytes[i] % ALPHA_CAPS.length];
        }
        return result;
    }

    private toUserResponse(user: UserWithRoles): AuthUserResponse {
        return {
            id: user.id.toString(),
            username: user.username,
            email: user.email,
            profilePictureUrl: user.profilePictureUrl,
            provider: user.provider,
            roles: user.roles.map((r) => r.role),
        };
    }
}
