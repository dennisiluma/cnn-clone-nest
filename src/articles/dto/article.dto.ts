import { Type } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateArticleRequestDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsNotEmpty()
  content!: string;

  @Type(() => String)
  @IsNotEmpty()
  categoryId!: string | number;
}

export class UpdateArticleRequestDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @Type(() => String)
  categoryId?: string | number;
}

export type ArticleStatusValue = 'DRAFT' | 'PUBLISHED' | string;

export interface ArticleResponseDto {
  id: string | number;
  title: string;
  slug: string;
  content: string;
  coverImageUrl: string | null;
  status: ArticleStatusValue;
  authorUsername: string | null;
  authorImageUrl: string | null;
  categoryId: string | number | null;
  categoryName: string | null;
  publishedAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ArticleSliceResponse {
  content: ArticleResponseDto[];
  number: number;
  size: number;
  hasNext: boolean;
  last: boolean;
}


export class UploadedArticleFile {
    buffer: Buffer;
    mimetype: string;
    originalname: string;
    size: number;
}