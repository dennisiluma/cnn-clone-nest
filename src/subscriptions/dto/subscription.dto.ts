import { IsEmail, IsNotEmpty } from 'class-validator';

export class SubscribeRequestDto {
  @IsEmail({}, { message: 'Invalid email format' })
  @IsNotEmpty({ message: 'Email is required' })
  email!: string;
}

export interface SubscriptionResponseDto {
  id: string | number;
  email: string;
  active: boolean;
  createdAt: Date | string;
}
