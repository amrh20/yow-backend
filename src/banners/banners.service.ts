import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter } from 'mongoose';
import { parseObjectId } from '../common/utils/object-id';
import { CreateBannerDto } from './dto/create-banner.dto';
import { ListBannersQueryDto } from './dto/list-banners-query.dto';
import { StorefrontBannersQueryDto } from './dto/storefront-banners-query.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import {
  Banner,
  BannerDocument,
  BannerSection,
  BannerTargetType,
} from './schemas/banner.schema';

export interface BannerResponse {
  id: string;
  section: BannerSection;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  imageUrl: string;
  images: string[];
  targetType: BannerTargetType;
  targetId: string | null;
  sortOrder: number;
  isActive: boolean;
  startDate: Date | null;
  endDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type StorefrontBannersGrouped = Record<BannerSection, BannerResponse[]>;

@Injectable()
export class BannersService {
  constructor(
    @InjectModel(Banner.name)
    private readonly bannerModel: Model<BannerDocument>,
  ) {}

  async create(dto: CreateBannerDto): Promise<BannerResponse> {
    const targetType = dto.targetType ?? BannerTargetType.None;
    const { images, imageUrl } = this.normalizeImageInput(dto);

    const banner = await this.bannerModel.create({
      section: dto.section,
      titleEn: dto.titleEn ?? '',
      titleAr: dto.titleAr ?? '',
      descriptionEn: dto.descriptionEn ?? '',
      descriptionAr: dto.descriptionAr ?? '',
      images,
      imageUrl,
      targetType,
      targetId:
        targetType === BannerTargetType.None ? null : (dto.targetId ?? null),
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
      startDate: dto.startDate ?? null,
      endDate: dto.endDate ?? null,
    });
    return this.toResponse(banner);
  }

  async findAll(query: ListBannersQueryDto): Promise<BannerResponse[]> {
    const filter: QueryFilter<Banner> = {};
    if (query.section !== undefined) {
      filter.section = query.section;
    }
    if (query.isActive !== undefined) {
      filter.isActive = query.isActive;
    }

    const banners = await this.bannerModel
      .find(filter)
      .sort({ section: 1, sortOrder: 1 })
      .exec();

    return banners.map((banner) => this.toResponse(banner));
  }

  async findOne(id: string): Promise<BannerResponse> {
    const banner = await this.bannerModel
      .findById(parseObjectId(id, 'bannerId'))
      .exec();
    if (!banner) {
      throw new NotFoundException('Banner not found');
    }
    return this.toResponse(banner);
  }

  async update(id: string, dto: UpdateBannerDto): Promise<BannerResponse> {
    const update: Record<string, unknown> = { ...dto };

    if (dto.targetType === BannerTargetType.None) {
      update.targetId = null;
    }

    if (dto.images !== undefined || dto.imageUrl !== undefined) {
      const { images, imageUrl } = this.normalizeImageInput(dto);
      update.images = images;
      update.imageUrl = imageUrl;
    }

    const banner = await this.bannerModel
      .findByIdAndUpdate(parseObjectId(id, 'bannerId'), update, {
        new: true,
        runValidators: true,
      })
      .exec();
    if (!banner) {
      throw new NotFoundException('Banner not found');
    }
    return this.toResponse(banner);
  }

  async remove(id: string): Promise<{ id: string }> {
    const banner = await this.bannerModel
      .findByIdAndDelete(parseObjectId(id, 'bannerId'))
      .exec();
    if (!banner) {
      throw new NotFoundException('Banner not found');
    }
    return { id: banner.id };
  }

  async findStorefront(
    query: StorefrontBannersQueryDto,
  ): Promise<BannerResponse[] | StorefrontBannersGrouped> {
    const now = new Date();
    const filter: QueryFilter<Banner> = {
      isActive: true,
      $and: [
        {
          $or: [
            { startDate: null },
            { startDate: { $exists: false } },
            { startDate: { $lte: now } },
          ],
        },
        {
          $or: [
            { endDate: null },
            { endDate: { $exists: false } },
            { endDate: { $gte: now } },
          ],
        },
      ],
    };

    if (query.section) {
      filter.section = query.section;
    }

    const banners = await this.bannerModel
      .find(filter)
      .sort({ sortOrder: 1 })
      .exec();

    const items = banners.map((banner) => this.toResponse(banner));

    if (query.section) {
      return items;
    }

    const grouped: StorefrontBannersGrouped = {
      [BannerSection.Hero]: [],
      [BannerSection.PromoTop]: [],
      [BannerSection.MidBanner]: [],
      [BannerSection.BottomBanner]: [],
    };

    for (const item of items) {
      grouped[item.section].push(item);
    }

    return grouped;
  }

  private normalizeImageInput(input: {
    images?: string[];
    imageUrl?: string;
  }): { images: string[]; imageUrl: string } {
    if (input.images && input.images.length > 0) {
      return {
        images: input.images,
        imageUrl: input.images[0],
      };
    }

    if (input.imageUrl) {
      return {
        images: [input.imageUrl],
        imageUrl: input.imageUrl,
      };
    }

    return { images: [], imageUrl: '' };
  }

  private toResponse(banner: BannerDocument): BannerResponse {
    const images =
      banner.images?.length > 0
        ? banner.images
        : banner.imageUrl
          ? [banner.imageUrl]
          : [];

    return {
      id: banner.id,
      section: banner.section,
      titleEn: banner.titleEn,
      titleAr: banner.titleAr,
      descriptionEn: banner.descriptionEn,
      descriptionAr: banner.descriptionAr,
      images,
      imageUrl: images[0] ?? '',
      targetType: banner.targetType,
      targetId: banner.targetId,
      sortOrder: banner.sortOrder,
      isActive: banner.isActive,
      startDate: banner.startDate,
      endDate: banner.endDate,
      createdAt: banner.createdAt,
      updatedAt: banner.updatedAt,
    };
  }
}
