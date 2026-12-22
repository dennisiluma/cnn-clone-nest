import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import type { AuthProvider, Role } from '../../generated/prisma/client.js';

export class RegisterRequestDto {
  @IsString()
  @MinLength(3, { message: 'Username must be between 3 and 50 characters' })
  username: string;

  @IsEmail({}, { message: 'Email should be valid' })
  email: string;

  @IsString()
  @MinLength(3, { message: 'Password must be at least 3 characters' })
  password: string;

  @IsOptional()
  @IsString()
  role?: string;
}

export class LoginRequestDto {
  @IsString()
  emailOrUsername: string;

  @IsString()
  password: string;
}

export class ForgotPasswordRequestDto {
  @IsEmail({}, { message: 'Email should be valid' })
  email: string;
}

export class ResetPasswordRequestDto {
  @IsString()
  @MinLength(5)
  code: string;

  @IsString()
  @MinLength(3, { message: 'Password must be at least 3 characters' })
  newPassword: string;
}

export interface AuthUserResponse {
  id: string;
  username: string;
  email: string;
  profilePictureUrl: string | null;
  provider: AuthProvider;
  roles: Role[];
}

export interface LoginResponseDto {
  token: string;
  user: AuthUserResponse;
}
