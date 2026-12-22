import {
    BadRequestException,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Post,
    Query,
} from '@nestjs/common';
import type { Role } from '../generated/prisma/client.js';
import { UsersService } from './users.service.js';
import { Roles } from '../auth/auth-guard.js';



const VALID_ROLES = new Set<Role>(['USER', 'AUTHOR', 'ADMIN']);



@Controller('admin/users')
@Roles('ADMIN')
export class AdminUsersController {

    constructor(private readonly usersService: UsersService) { }


    private parseRoleParam(rawRole?: string): Role {
        const normalized = rawRole?.trim().toUpperCase() as Role | undefined;
        if (!normalized || !VALID_ROLES.has(normalized)) {
            throw new BadRequestException('Invalid role');
        }
        return normalized;
    }
    private parseOptionalRoleParam(rawRole?: string): Role | undefined {
        if (rawRole === undefined || rawRole === '') {
            return undefined;
        }
        return this.parseRoleParam(rawRole);
    }

    private parseIdentifierParam(identifier?: string): string {
        const normalized = identifier?.trim();
        if (!normalized) {
            throw new BadRequestException('User identifier is required');
        }
        return normalized;
    }


    @Post('roles')
    @HttpCode(HttpStatus.OK)
    async addRoleToUser(
        @Query('identifier') identifier?: string,
        @Query('role') roleParam?: string,
    ) {
        const userIdentifier = this.parseIdentifierParam(identifier);
        const role = this.parseRoleParam(roleParam);

        await this.usersService.addRoleToUser(userIdentifier, role);
        return {
            status: 200,
            message: `Role ${role} successfully added to user: ${userIdentifier}`,
            data: null,
        };
    }


    @Delete('roles')
    async removeRoleFromUser(
        @Query('identifier') identifier?: string,
        @Query('role') roleParam?: string,
    ) {
        const userIdentifier = this.parseIdentifierParam(identifier);
        const role = this.parseRoleParam(roleParam);

        await this.usersService.removeRoleFromUser(userIdentifier, role);
        return {
            status: 200,
            message: `Role ${role} successfully removed from user: ${userIdentifier}`,
            data: null,
        };
    }


    @Get('users')
    async getUsers(@Query('role') roleParam?: string) {
        const role = this.parseOptionalRoleParam(roleParam);
        const users = await this.usersService.getAllUsersByRole(role);
        return {
            status: 200,
            message: 'Users retrieved successfully',
            data: users,
        };
    }

}