import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { BannerSection } from '../schemas/banner.schema';

export class ListBannersQueryDto {
  @IsOptional()
  @IsEnum(BannerSection)
  section?: BannerSection;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === true || value === 'true' || value === '1') {
      return true;
    }
    if (value === false || value === 'false' || value === '0') {
      return false;
    }
    return value;
  })
  @IsBoolean()
  isActive?: boolean;
}
