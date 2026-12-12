import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  PaginationQueryDto,
  resolvePagination,
} from '../common/dto/pagination-query.dto';
import { parseObjectId } from '../common/utils/object-id';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Category, CategoryDocument } from './schemas/category.schema';

export interface CategoryResponse {
  id: string;
  name: string;
  imageUrl: string;
  backgroundImage: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  async create(dto: CreateCategoryDto): Promise<CategoryResponse> {
    const category = await this.categoryModel.create({
      name: dto.name,
      imageUrl: dto.imageUrl ?? '',
      backgroundImage: dto.backgroundImage ?? '',
      isActive: dto.isActive ?? true,
    });
    return this.toResponse(category);
  }

  async findAll(query: PaginationQueryDto) {
    const { page, pageSize, skip } = resolvePagination(query);
    const [items, total] = await Promise.all([
      this.categoryModel
        .find()
        .sort({ name: 1 })
        .skip(skip)
        .limit(pageSize)
        .exec(),
      this.categoryModel.countDocuments().exec(),
    ]);

    return {
      items: items.map((category) => this.toResponse(category)),
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: string): Promise<CategoryResponse> {
    const category = await this.categoryModel
      .findById(parseObjectId(id, 'categoryId'))
      .exec();
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return this.toResponse(category);
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryResponse> {
    const update: Record<string, unknown> = { ...dto };
    if (dto.backgroundImage === null) {
      update.backgroundImage = '';
    }

    const category = await this.categoryModel
      .findByIdAndUpdate(parseObjectId(id, 'categoryId'), update, {
        new: true,
        runValidators: true,
      })
      .exec();
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return this.toResponse(category);
  }

  async remove(id: string): Promise<{ id: string }> {
    const category = await this.categoryModel
      .findByIdAndDelete(parseObjectId(id, 'categoryId'))
      .exec();
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    await this.productModel
      .updateMany({ categoryId: category._id }, { categoryId: null })
      .exec();
    return { id: category.id };
  }

  private toResponse(category: CategoryDocument): CategoryResponse {
    return {
      id: category.id,
      name: category.name,
      imageUrl: category.imageUrl,
      backgroundImage: category.backgroundImage ?? '',
      isActive: category.isActive,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }
}
