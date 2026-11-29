import { IsString, MinLength } from 'class-validator';

export class StoreRefreshDto {
  @IsString()
  @MinLength(1)
  refreshToken: string;
}
