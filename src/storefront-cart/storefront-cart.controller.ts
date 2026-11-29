import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentCustomer } from '../storefront/decorators/current-customer.decorator';
import { CustomerJwtAuthGuard } from '../storefront/guards/customer-jwt-auth.guard';
import type { AuthenticatedCustomer } from '../storefront-auth/strategies/customer-jwt.strategy';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { ApplyCouponDto } from './dto/apply-coupon.dto';
import { CheckoutDto } from './dto/checkout.dto';
import { GuestCheckoutDto } from './dto/guest-checkout.dto';
import { TrackOrderQueryDto } from './dto/track-order-query.dto';
import { StorefrontCartService } from './storefront-cart.service';

@Controller('store')
export class StorefrontCartController {
  constructor(private readonly storefrontCartService: StorefrontCartService) {}

  @Post('checkout/guest')
  guestCheckout(@Body() dto: GuestCheckoutDto) {
    return this.storefrontCartService.guestCheckout(dto);
  }

  @Get('track-order')
  trackOrder(@Query() query: TrackOrderQueryDto) {
    return this.storefrontCartService.trackOrder(query.orderId, query.phone);
  }

  @Get('cart')
  @UseGuards(CustomerJwtAuthGuard)
  getCart(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.storefrontCartService.getCart(customer.customerId);
  }

  @Post('cart')
  @UseGuards(CustomerJwtAuthGuard)
  addItem(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() dto: AddCartItemDto,
  ) {
    return this.storefrontCartService.addItem(customer.customerId, dto);
  }

  @Post('cart/coupon')
  @UseGuards(CustomerJwtAuthGuard)
  applyCoupon(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() dto: ApplyCouponDto,
  ) {
    return this.storefrontCartService.applyCoupon(
      customer.customerId,
      dto.code,
    );
  }

  @Delete('cart/coupon')
  @UseGuards(CustomerJwtAuthGuard)
  removeCoupon(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.storefrontCartService.removeCoupon(customer.customerId);
  }

  @Delete('cart/:itemId')
  @UseGuards(CustomerJwtAuthGuard)
  removeItem(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('itemId') itemId: string,
  ) {
    return this.storefrontCartService.removeItem(customer.customerId, itemId);
  }

  @Post('checkout')
  @UseGuards(CustomerJwtAuthGuard)
  checkout(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() dto: CheckoutDto,
  ) {
    return this.storefrontCartService.checkout(customer.customerId, dto);
  }
}