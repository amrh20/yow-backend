import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { StorefrontProfileController } from './storefront-profile.controller';

@Module({
  imports: [CustomersModule],
  controllers: [StorefrontProfileController],
})
export class StorefrontProfileModule {}