import { Transform } from 'class-transformer';
import { IsString, MinLength } from 'class-validator';

export class StoreRegisterDto {
  @IsString()
  @MinLength(2)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  fullName: string;

  @IsString()
  @MinLength(8)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  mobileNumber: string;

  @IsString()
  @MinLength(8)
  password: string;
}