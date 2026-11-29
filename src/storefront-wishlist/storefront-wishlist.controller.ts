import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentCustomer } from '../storefront/decorators/current-customer.decorator';
import { CustomerJwtAuthGuard } from '../storefront/guards/customer-jwt-auth.guard';
import type { AuthenticatedCustomer } from '../storefront-auth/strategies/customer-jwt.strategy';
import { ToggleWishlistDto } from './dto/toggle-wishlist.dto';
import { StorefrontWishlistService } from './storefront-wishlist.service';

@Controller('store/wishlist')
@UseGuards(CustomerJwtAuthGuard)
export class StorefrontWishlistController {
  constructor(private readonly wishlistService: StorefrontWishlistService) {}

  @Get()
  getWishlist(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.wishlistService.getWishlist(customer.customerId);
  }

  @Post('toggle')
  toggle(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() dto: ToggleWishlistDto,
  ) {
    return this.wishlistService.toggle(customer.customerId, dto.productId);
  }

  @Delete(':productId')
  remove(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('productId') productId: string,
  ) {
    return this.wishlistService.remove(customer.customerId, productId);
  }
}
