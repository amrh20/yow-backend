import { Transform } from 'class-transformer';
import { IsString, MinLength } from 'class-validator';

export class TrackOrderQueryDto {
  @IsString()
  @MinLength(1)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  orderId: string;

  @IsString()
  @MinLength(1)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  phone: string;
}