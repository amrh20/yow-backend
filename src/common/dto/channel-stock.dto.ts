import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class ChannelStockDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  yow: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  amazon: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  noon: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  jumia: number;
}
