import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CustomersService } from '../customers/customers.service';
import { CurrentCustomer } from '../storefront/decorators/current-customer.decorator';
import { CustomerJwtAuthGuard } from '../storefront/guards/customer-jwt-auth.guard';
import type { AuthenticatedCustomer } from '../storefront-auth/strategies/customer-jwt.strategy';
import { UpsertAddressDto } from './dto/upsert-address.dto';

@Controller('store/profile')
@UseGuards(CustomerJwtAuthGuard)
export class StorefrontProfileController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  getProfile(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.customersService.getPublicProfile(customer.customerId);
  }

  @Post('addresses')
  addAddress(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() dto: UpsertAddressDto,
  ) {
    return this.customersService.addAddress(customer.customerId, dto);
  }

  @Patch('addresses/:addressId')
  updateAddress(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('addressId') addressId: string,
    @Body() dto: UpsertAddressDto,
  ) {
    return this.customersService.updateAddress(
      customer.customerId,
      addressId,
      dto,
    );
  }

  @Delete('addresses/:addressId')
  removeAddress(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('addressId') addressId: string,
  ) {
    return this.customersService.removeAddress(customer.customerId, addressId);
  }

  @Patch('addresses/:addressId/default')
  setDefaultAddress(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('addressId') addressId: string,
  ) {
    return this.customersService.setDefaultAddress(
      customer.customerId,
      addressId,
    );
  }
}