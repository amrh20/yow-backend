import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FulfillmentType } from '../../common/enums/fulfillment-type.enum';

export const CHANNEL_INPUTS = [
  'Yow',
  'Amazon',
  'Noon',
  'Jumia',
  'YOW',
  'AMAZON',
  'NOON',
  'JUMIA',
] as const;

export const SOURCE_INPUTS = [
  'WhatsApp',
  'Facebook',
  'Instagram',
  'Call',
  'Amazon',
  'Noon',
  'Jumia',
  'WHATSAPP',
  'FACEBOOK',
  'INSTAGRAM',
  'CALL',
  'AMAZON',
  'NOON',
  'JUMIA',
] as const;

export class CreateManualOrderItemDto {
  @IsMongoId()
  productId: string;

  @Transform(({ value }: { value: unknown }) =>
    value === '' || value === undefined ? null : value,
  )
  @ValidateIf((_object, value) => value !== null)
  @IsMongoId()
  combinationId: string | null;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  productName: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  sku: string;

  @IsOptional()
  @IsString()
  variantName?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity: number;

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  unitPrice: number;

  @IsEnum(FulfillmentType)
  fulfillmentType: FulfillmentType;
}

export class CreateManualOrderDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  customerName: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  phone: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;

  @IsIn(CHANNEL_INPUTS)
  channel: (typeof CHANNEL_INPUTS)[number];

  @Transform(({ value }: { value: unknown }) =>
    value === '' || value === undefined ? null : value,
  )
  @ValidateIf((_object, value) => value !== null)
  @IsIn(SOURCE_INPUTS)
  source: (typeof SOURCE_INPUTS)[number] | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateManualOrderItemDto)
  items: CreateManualOrderItemDto[];
}
