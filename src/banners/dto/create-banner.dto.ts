import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import {
  BannerSection,
  BannerTargetType,
} from '../schemas/banner.schema';

export class CreateBannerDto {
  @IsEnum(BannerSection)
  section: BannerSection;

  @IsOptional()
  @IsString()
  titleEn?: string;

  @IsOptional()
  @IsString()
  titleAr?: string;

  @IsOptional()
  @IsString()
  descriptionEn?: string;

  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ValidateIf(
    (dto: CreateBannerDto) => !dto.images || dto.images.length === 0,
  )
  @IsString()
  @IsNotEmpty({ message: 'Either images or imageUrl is required' })
  imageUrl?: string;

  @IsOptional()
  @IsEnum(BannerTargetType)
  targetType?: BannerTargetType;

  @ValidateIf(
    (dto: CreateBannerDto) =>
      (dto.targetType ?? BannerTargetType.None) !== BannerTargetType.None,
  )
  @IsString()
  @IsNotEmpty()
  targetId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date | null;
}
