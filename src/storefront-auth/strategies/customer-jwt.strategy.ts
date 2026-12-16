import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { CustomersService } from '../../customers/customers.service';

export const CUSTOMER_JWT_STRATEGY = 'customer-jwt';

export interface CustomerJwtPayload {
  sub: string;
  mobileNumber: string;
  type: 'customer';
  tokenUse?: string;
}

export interface AuthenticatedCustomer {
  customerId: string;
  mobileNumber: string;
}

@Injectable()
export class CustomerJwtStrategy extends PassportStrategy(
  Strategy,
  CUSTOMER_JWT_STRATEGY,
) {
  constructor(
    configService: ConfigService,
    private readonly customersService: CustomersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: CustomerJwtPayload): Promise<AuthenticatedCustomer> {
    if (payload.type !== 'customer' || payload.tokenUse === 'refresh') {
      throw new UnauthorizedException();
    }

    let customer;
    try {
      customer = await this.customersService.findById(payload.sub);
    } catch {
      throw new UnauthorizedException();
    }

    if (customer.isBlocked) {
      throw new UnauthorizedException('Account is blocked');
    }

    return {
      customerId: customer.id,
      mobileNumber: customer.mobileNumber,
    };
  }
}
