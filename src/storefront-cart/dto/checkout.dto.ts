import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsMongoId,
  IsNumber,
  IsOptional,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { UpsertAddressDto } from '../../storefront-profile/dto/upsert-address.dto';

export class CheckoutDto {
  @ValidateIf((dto: CheckoutDto) => !dto.address)
  @IsMongoId()
  addressId?: string;

  @ValidateIf((dto: CheckoutDto) => !dto.addressId)
  @ValidateNested()
  @Type(() => UpsertAddressDto)
  address?: UpsertAddressDto;

  @IsOptional()
  @IsBoolean()
  saveAddress?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;
}
