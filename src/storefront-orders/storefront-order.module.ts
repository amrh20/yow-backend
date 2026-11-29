import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OrdersModule } from '../orders/orders.module';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import { ReviewsModule } from '../reviews/reviews.module';
import { StorefrontOrderController } from './storefront-order.controller';
import { StorefrontOrderService } from './storefront-order.service';

@Module({
  imports: [
    OrdersModule,
    ReviewsModule,
    MongooseModule.forFeature([{ name: Order.name, schema: OrderSchema }]),
  ],
  controllers: [StorefrontOrderController],
  providers: [StorefrontOrderService],
})
export class StorefrontOrderModule {}
