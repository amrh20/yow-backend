import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { BannersModule } from './banners/banners.module';
import { CategoriesModule } from './categories/categories.module';
import { CouponsModule } from './coupons/coupons.module';
import { OrdersModule } from './orders/orders.module';
import { ProductsModule } from './products/products.module';
import { UsersModule } from './users/users.module';
import { CustomersModule } from './customers/customers.module';
import { StorefrontAuthModule } from './storefront-auth/storefront-auth.module';
import { StorefrontCatalogModule } from './storefront-catalog/storefront-catalog.module';
import { StorefrontProfileModule } from './storefront-profile/storefront-profile.module';
import { StorefrontCartModule } from './storefront-cart/storefront-cart.module';
import { StorefrontOrderModule } from './storefront-orders/storefront-order.module';
import { StorefrontWishlistModule } from './storefront-wishlist/storefront-wishlist.module';
import { UploadsModule } from './uploads/uploads.module';
import { NotificationsModule } from './notifications/notifications.module';
import { EventsModule } from './events/events.module';
import { ReviewsModule } from './reviews/reviews.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGODB_URI'),
      }),
    }),
    UsersModule,
    AuthModule,
    CategoriesModule,
    CouponsModule,
    ProductsModule,
    OrdersModule,
    CustomersModule,
    ReviewsModule,
    BannersModule,
    StorefrontAuthModule,
    StorefrontCatalogModule,
    StorefrontProfileModule,
    StorefrontCartModule,
    StorefrontOrderModule,
    StorefrontWishlistModule,
    UploadsModule,
    NotificationsModule,
    EventsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
