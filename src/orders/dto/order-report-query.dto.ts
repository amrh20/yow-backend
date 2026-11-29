import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString } from 'class-validator';

export class OrderReportQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsIn(['all', 'yow', 'amazon', 'noon', 'jumia'])
  channel?: 'all' | 'yow' | 'amazon' | 'noon' | 'jumia';

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value === undefined ? undefined : value,
  )
  @IsString()
  source?: string;
}
