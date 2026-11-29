import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { resolvePagination } from '../common/dto/pagination-query.dto';
import { isDuplicateKeyError } from '../common/utils/mongo';
import { parseObjectId } from '../common/utils/object-id';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { ListCouponsQueryDto } from './dto/list-coupons-query.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { Coupon, CouponDocument, DiscountType } from './schemas/coupon.schema';

export interface CouponResponse {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  startDate: Date;
  endDate: Date;
  usageLimit: number | null;
  usedCount: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name)
    private readonly couponModel: Model<CouponDocument>,
  ) {}

  async create(dto: CreateCouponDto): Promise<CouponResponse> {
    try {
      const coupon = await this.couponModel.create({
        code: dto.code,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        startDate: dto.startDate,
        endDate: dto.endDate,
        usageLimit: dto.usageLimit ?? null,
        usedCount: 0,
        isActive: dto.isActive ?? true,
      });
      return this.toResponse(coupon);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('Coupon code already exists');
      }
      throw error;
    }
  }

  async findAll(query: ListCouponsQueryDto) {
    const { page, pageSize, skip } = resolvePagination(query);
    const filter = query.search
      ? { code: { $regex: escapeRegex(query.search), $options: 'i' } }
      : {};
    const [items, total] = await Promise.all([
      this.couponModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .exec(),
      this.couponModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map((coupon) => this.toResponse(coupon)),
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: string): Promise<CouponResponse> {
    const coupon = await this.couponModel
      .findById(parseObjectId(id, 'couponId'))
      .exec();
    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }
    return this.toResponse(coupon);
  }

  async update(id: string, dto: UpdateCouponDto): Promise<CouponResponse> {
    try {
      const coupon = await this.couponModel
        .findByIdAndUpdate(parseObjectId(id, 'couponId'), dto, {
          new: true,
          runValidators: true,
        })
        .exec();
      if (!coupon) {
        throw new NotFoundException('Coupon not found');
      }
      return this.toResponse(coupon);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('Coupon code already exists');
      }
      throw error;
    }
  }

  async remove(id: string): Promise<{ id: string }> {
    const coupon = await this.couponModel
      .findByIdAndDelete(parseObjectId(id, 'couponId'))
      .exec();
    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }
    return { id: coupon.id };
  }

  private toResponse(coupon: CouponDocument): CouponResponse {
    return {
      id: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      startDate: coupon.startDate,
      endDate: coupon.endDate,
      usageLimit: coupon.usageLimit,
      usedCount: coupon.usedCount,
      isActive: coupon.isActive,
      createdAt: coupon.createdAt,
      updatedAt: coupon.updatedAt,
    };
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
