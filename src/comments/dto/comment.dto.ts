import { IsNotEmpty, IsString } from 'class-validator';

export class CreateCommentRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Comment content is required' })
  content!: string;
}

export interface CommentResponseDto {
  id: string | number;
  content: string;
  username: string;
  userProfilePictureUrl: string | null;
  createdAt: Date | string;
}
