import { Controller, Get, Query } from '@nestjs/common';
import { BannersService } from './banners.service';
import { StorefrontBannersQueryDto } from './dto/storefront-banners-query.dto';

@Controller('store/banners')
export class StorefrontBannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Get()
  findAll(@Query() query: StorefrontBannersQueryDto) {
    return this.bannersService.findStorefront(query);
  }
}
