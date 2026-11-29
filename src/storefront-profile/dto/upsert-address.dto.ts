import { Transform, Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class UpsertAddressDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  city: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  area?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  district?: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  mainAddress: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  additionalDetails?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  buildingNumber?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  floor?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  apartment?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  postalCode?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;
}
