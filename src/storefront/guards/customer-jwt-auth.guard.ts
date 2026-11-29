import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CUSTOMER_JWT_STRATEGY } from '../../storefront-auth/strategies/customer-jwt.strategy';

@Injectable()
export class CustomerJwtAuthGuard extends AuthGuard(CUSTOMER_JWT_STRATEGY) {}