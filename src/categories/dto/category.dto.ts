import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class CategoryRequestDto {
  @IsOptional()
  id?: string | number;

  @IsString()
  @IsNotEmpty({ message: 'Category name is required' })
  name!: string;
}

export interface CategoryResponseDto {
  id: string | number;
  name: string;
  slug: string;
  createdAt: Date | string;
}




