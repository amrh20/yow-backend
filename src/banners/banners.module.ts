import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminBannersController } from './admin-banners.controller';
import { BannersService } from './banners.service';
import { Banner, BannerSchema } from './schemas/banner.schema';
import { StorefrontBannersController } from './storefront-banners.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Banner.name, schema: BannerSchema }]),
  ],
  controllers: [AdminBannersController, StorefrontBannersController],
  providers: [BannersService],
  exports: [BannersService],
})
export class BannersModule {}
