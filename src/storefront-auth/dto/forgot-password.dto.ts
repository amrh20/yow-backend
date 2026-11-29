import { Transform } from 'class-transformer';
import { IsString } from 'class-validator';

export class StoreForgotPasswordDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  mobileNumber: string;
}