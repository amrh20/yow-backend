import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class AddCartItemDto {
  @IsString()
  productId: string;

  @IsOptional()
  @IsString()
  combinationId?: string;

  @IsInt()
  @Min(1)
  @Transform(({ value }) => Number(value))
  quantity: number;
}