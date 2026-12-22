import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService as NestJwtService } from '@nestjs/jwt';
import type { Role } from '../generated/prisma/client.js';


export type JwtRole = Role;


export interface JwtTokenPayload {
    sub: string;
    email: string;
    role: JwtRole;
}

@Injectable()
export class JwtService {
    constructor(
        private readonly nestJwt: NestJwtService,
        private readonly config: ConfigService,
    ) { }

    async signToken(user: {
        id: string;
        email: string;
        role: JwtRole;
    }): Promise<string> {

        const secret = this.requireEnv('JWT_SECRET');
        const expiresIn = this.requireEnv('JWT_EXPIRES_IN') as never;


        return this.nestJwt.signAsync(
            {
                sub: user.id,
                email: user.email,
                role: user.role,
            } satisfies JwtTokenPayload,
            { secret, expiresIn },
        );
    }

    async verifyToken(token: string): Promise<JwtTokenPayload> {
        const secret = process.env.JWT_SECRET
        try {
            return await this.nestJwt.verifyAsync<JwtTokenPayload>(token, { secret });
        } catch (error) {
            console.error('JWT verify failed:', error);
            throw new UnauthorizedException('Invalid or expired token');
        }
    }

    private requireEnv(key: string): string {
        const value = this.config.get<string>(key) ?? process.env[key];
        if (!value) {
            throw new Error(`Missing required environment variable: ${key}`);
        }
        return value;
    }

}
