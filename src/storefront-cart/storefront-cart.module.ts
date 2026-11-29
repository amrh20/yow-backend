import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CustomersModule } from '../customers/customers.module';
import { Coupon, CouponSchema } from '../coupons/schemas/coupon.schema';
import { OrdersModule } from '../orders/orders.module';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { StorefrontCartController } from './storefront-cart.controller';
import { StorefrontCartService } from './storefront-cart.service';

@Module({
  imports: [
    CustomersModule,
    OrdersModule,
    MongooseModule.forFeature([
      { name: Product.name, schema: ProductSchema },
      { name: Coupon.name, schema: CouponSchema },
    ]),
  ],
  controllers: [StorefrontCartController],
  providers: [StorefrontCartService],
})
export class StorefrontCartModule {}