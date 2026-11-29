import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

export class CatalogQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  q?: string;
}
