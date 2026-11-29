import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class ApplyCouponDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  code: string;
}
