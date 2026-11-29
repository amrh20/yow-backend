import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { CustomerJwtAuthGuard } from '../storefront/guards/customer-jwt-auth.guard';
import { StoreForgotPasswordDto } from './dto/forgot-password.dto';
import { StoreLoginDto } from './dto/login.dto';
import { StoreRefreshDto } from './dto/refresh.dto';
import { StoreRegisterDto } from './dto/register.dto';
import { StorefrontAuthService } from './storefront-auth.service';
import { AuthenticatedCustomer } from './strategies/customer-jwt.strategy';

@Controller('store/auth')
export class StorefrontAuthController {
  constructor(private readonly storefrontAuthService: StorefrontAuthService) {}

  @Post('register')
  register(@Body() dto: StoreRegisterDto) {
    return this.storefrontAuthService.register(
      dto.fullName,
      dto.mobileNumber,
      dto.password,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: StoreLoginDto) {
    return this.storefrontAuthService.login(dto.mobileNumber, dto.password);
  }

  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  forgotPassword(@Body() dto: StoreForgotPasswordDto) {
    return this.storefrontAuthService.forgotPassword(dto.mobileNumber);
  }

  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() dto: StoreRefreshDto) {
    return this.storefrontAuthService.refresh(dto.refreshToken);
  }

  @UseGuards(CustomerJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  logout(@Req() req: Request & { user: AuthenticatedCustomer }) {
    return this.storefrontAuthService.logout(req.user.customerId);
  }
}