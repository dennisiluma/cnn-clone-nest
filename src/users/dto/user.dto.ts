import { IsEnum, IsNotEmpty, IsString, MinLength } from 'class-validator';
import type { Role } from '../../generated/prisma/client.js';



export class ChangePasswordRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Old password is required' })
  oldPassword!: string;

  @IsString()
  @MinLength(3, { message: 'New password must be at least 3 characters long' })
  newPassword!: string;
}

export class RoleMutationRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'User identifier is required' })
  identifier!: string;

  @IsEnum(['USER', 'AUTHOR', 'ADMIN'], { message: 'Invalid role' })
  role!: Role;
}

export interface UploadedProfileFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface UserResponseDto {
  id: string | number;
  username: string;
  email: string;
  profilePictureUrl: string | null;
  provider: string;
  roles: string[];
}
