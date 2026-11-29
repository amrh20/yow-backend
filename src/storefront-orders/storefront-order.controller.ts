import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentCustomer } from '../storefront/decorators/current-customer.decorator';
import { CustomerJwtAuthGuard } from '../storefront/guards/customer-jwt-auth.guard';
import type { AuthenticatedCustomer } from '../storefront-auth/strategies/customer-jwt.strategy';
import { StorefrontOrderService } from './storefront-order.service';

@Controller('store/orders')
@UseGuards(CustomerJwtAuthGuard)
export class StorefrontOrderController {
  constructor(
    private readonly storefrontOrderService: StorefrontOrderService,
  ) {}

  @Get('me')
  listMine(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.storefrontOrderService.listForCustomer(customer.customerId);
  }

  @Get('active')
  findActive(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.storefrontOrderService.findActive(customer.customerId);
  }

  @Get(':id')
  trackMine(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('id') id: string,
  ) {
    return this.storefrontOrderService.trackMine(customer.customerId, id);
  }
}
