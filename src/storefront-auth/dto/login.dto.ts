import { Transform } from 'class-transformer';
import { IsString, MinLength } from 'class-validator';

export class StoreLoginDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  mobileNumber: string;

  @IsString()
  @MinLength(1)
  password: string;
}