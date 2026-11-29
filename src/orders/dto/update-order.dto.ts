import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { OrderStatus } from '../../common/enums/order-status.enum';
import {
  CHANNEL_INPUTS,
  CreateManualOrderItemDto,
  SOURCE_INPUTS,
} from './create-manual-order.dto';

export class UpdateOrderDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  customerName?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  phone?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  address?: string;

  @IsOptional()
  @IsIn(CHANNEL_INPUTS)
  channel?: (typeof CHANNEL_INPUTS)[number];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value === undefined ? null : value,
  )
  @ValidateIf((_object, value) => value !== null)
  @IsIn(SOURCE_INPUTS)
  source?: (typeof SOURCE_INPUTS)[number] | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateManualOrderItemDto)
  items?: CreateManualOrderItemDto[];

  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;
}