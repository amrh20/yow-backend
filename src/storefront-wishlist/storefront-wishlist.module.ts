import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CustomersModule } from '../customers/customers.module';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { StorefrontCatalogModule } from '../storefront-catalog/storefront-catalog.module';
import { StorefrontWishlistController } from './storefront-wishlist.controller';
import { StorefrontWishlistService } from './storefront-wishlist.service';

@Module({
  imports: [
    CustomersModule,
    StorefrontCatalogModule,
    MongooseModule.forFeature([
      { name: Product.name, schema: ProductSchema },
    ]),
  ],
  controllers: [StorefrontWishlistController],
  providers: [StorefrontWishlistService],
})
export class StorefrontWishlistModule {}