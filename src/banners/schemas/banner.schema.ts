import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export enum BannerSection {
  Hero = 'HERO',
  PromoTop = 'PROMO_TOP',
  MidBanner = 'MID_BANNER',
  BottomBanner = 'BOTTOM_BANNER',
}

export enum BannerTargetType {
  None = 'NONE',
  Product = 'PRODUCT',
  Category = 'CATEGORY',
  Url = 'URL',
}

export type BannerDocument = HydratedDocument<Banner> & {
  createdAt: Date;
  updatedAt: Date;
};

@Schema({ timestamps: true, collection: 'banners' })
export class Banner {
  @Prop({ required: true, enum: BannerSection, index: true })
  section: BannerSection;

  @Prop({ default: '' })
  titleEn: string;

  @Prop({ default: '' })
  titleAr: string;

  @Prop({ default: '' })
  descriptionEn: string;

  @Prop({ default: '' })
  descriptionAr: string;

  @Prop({ default: '' })
  imageUrl: string;

  @Prop({ type: [String], default: [] })
  images: string[];

  @Prop({
    required: true,
    enum: BannerTargetType,
    default: BannerTargetType.None,
  })
  targetType: BannerTargetType;

  @Prop({ type: String, default: null })
  targetId: string | null;

  @Prop({ required: true, default: 0 })
  sortOrder: number;

  @Prop({ required: true, default: true })
  isActive: boolean;

  @Prop({ type: Date, default: null })
  startDate: Date | null;

  @Prop({ type: Date, default: null })
  endDate: Date | null;
}

export const BannerSchema = SchemaFactory.createForClass(Banner);
