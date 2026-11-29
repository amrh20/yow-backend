import { IsEnum, IsOptional } from 'class-validator';
import { BannerSection } from '../schemas/banner.schema';

export class StorefrontBannersQueryDto {
  @IsOptional()
  @IsEnum(BannerSection)
  section?: BannerSection;
}
