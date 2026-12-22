import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DbService } from '../db/db.service.js';
import type {
    CategoryRequestDto,
    CategoryResponseDto,
} from './dto/category.dto.js';



@Injectable()
export class CategoriesService {

    constructor(private readonly db: DbService) { }

    private generateSlug(name: string): string {
        return name
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s]/g, '')
            .replace(/\s+/g, '-');
    }

    private toResponse(category: {
        id: bigint | number | string;
        name: string;
        slug: string;
        createdAt: Date;
    }): CategoryResponseDto {
        return {
            id: typeof category.id === 'bigint' ? category.id.toString() : category.id,
            name: category.name,
            slug: category.slug,
            createdAt: category.createdAt,
        };
    }

    private parseId(rawId: string | number): bigint {
        const normalized = String(rawId).trim();
        if (!/^\d+$/.test(normalized)) {
            throw new BadRequestException(`Invalid category id: ${rawId}`);
        }
        return BigInt(normalized);
    }


    async getAllCategories(): Promise<CategoryResponseDto[]> {
        const categories = await this.db.category.findMany({
            orderBy: { id: 'asc' },
        });
        return categories.map((category) => this.toResponse(category));
    }


    async createOrUpdateCategory(
        request: CategoryRequestDto,
    ): Promise<{ data: CategoryResponseDto; isUpdate: boolean }> {
        const name = request.name?.trim();
        if (!name) {
            throw new BadRequestException('Category name is required');
        }

        const slug = this.generateSlug(name);

        if (request.id !== undefined && request.id !== null) {
            const id = this.parseId(request.id);

            const existing = await this.db.category.findUnique({ where: { id } });
            if (!existing) {
                throw new BadRequestException(`Category not found with id: ${request.id}`);
            }

            const duplicate = await this.db.category.findFirst({
                where: {
                    name: { equals: name, mode: 'insensitive' },
                    NOT: { id },
                },
            });
            if (duplicate) {
                throw new BadRequestException(`Category already exists: ${name}`);
            }

            const updated = await this.db.category.update({
                where: { id },
                data: { name, slug },
            });

            return { data: this.toResponse(updated), isUpdate: true };
        }

        const duplicate = await this.db.category.findFirst({
            where: { name: { equals: name, mode: 'insensitive' } },
        });
        if (duplicate) {
            throw new BadRequestException(`Category already exists: ${name}`);
        }

        const created = await this.db.category.create({
            data: { name, slug },
        });

        return { data: this.toResponse(created), isUpdate: false };
    }


    async deleteCategory(idParam: string): Promise<void> {
        const id = this.parseId(idParam);
        const existing = await this.db.category.findUnique({ where: { id } });
        if (!existing) {
            throw new NotFoundException(`Category not found with ID: ${idParam}`);
        }

        await this.db.category.delete({ where: { id } });
    }




}
