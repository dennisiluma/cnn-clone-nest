import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import { CategoryRequestDto } from './dto/category.dto.js';
import { Public, Roles } from '../auth/auth-guard.js';



@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) { }


  @Public()
  @Get()
  async getAllCategories() {
    const categories = await this.categoriesService.getAllCategories();
    return {
      status: 200,
      message: 'Categories retrieved successfully',
      data: categories,
    };
  }


  @Roles("ADMIN")
  @Post()
  @HttpCode(HttpStatus.OK)
  async createOrUpdateCategory(@Body() request: CategoryRequestDto) {
    const { data, isUpdate } =
      await this.categoriesService.createOrUpdateCategory(request);

    return {
      status: 200,
      message: isUpdate
        ? 'Category updated successfully'
        : 'Category created successfully',
      data,
    };
  }


  @Roles("ADMIN")
  @Delete(':id')
  async deleteCategory(@Param('id') id: string) {
    await this.categoriesService.deleteCategory(id);
    return {
      status: 200,
      message: 'Category deleted successfully',
      data: null,
    };
  }

}
