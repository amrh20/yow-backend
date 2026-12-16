import { IsBoolean } from 'class-validator';

export class UpdateCustomerBlockDto {
  @IsBoolean()
  isBlocked: boolean;
}
