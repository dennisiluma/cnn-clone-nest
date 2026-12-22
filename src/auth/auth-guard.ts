import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
    SetMetadata,
    UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Role } from '../generated/prisma/client.js';
import { JwtService, type JwtTokenPayload } from '../jwt/jwt.service.js';


export const IS_PUBLIC_KEY = 'isPublic';
// Marks a route/controller to skip JWT auth.
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
// Restricts a route/controller to specific roles.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export interface AuthenticatedPayload extends JwtTokenPayload {
    roles?: Role[];
}

export interface AuthenticatedRequest extends Request {
    user?: AuthenticatedPayload;
}


// Authentication: verifies Bearer JWT and attaches req.user.
@Injectable()
export class JwtAuthGuard implements CanActivate {
    constructor(
        private readonly jwtService: JwtService,
        private readonly reflector: Reflector,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (isPublic) return true;

        const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const authHeader = req.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) {
            throw new UnauthorizedException('Missing or invalid Authorization header');
        }

        const token = authHeader.slice('Bearer '.length).trim();
        req.user = await this.jwtService.verifyToken(token);
        return true;
    }
}



// Authorization: checks if req.user has any role required by @Roles().
@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!requiredRoles?.length) return true;

        const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const userRoles =
            req.user?.roles ?? (req.user?.role ? [req.user.role] : []);

        if (!requiredRoles.some((role) => userRoles.includes(role))) {
            throw new ForbiddenException('Insufficient permissions for this action');
        }
        return true;
    }
}