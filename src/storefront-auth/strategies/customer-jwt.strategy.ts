import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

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
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  validate(payload: CustomerJwtPayload): AuthenticatedCustomer {
    if (payload.type !== 'customer' || payload.tokenUse === 'refresh') {
      throw new UnauthorizedException();
    }
    return {
      customerId: payload.sub,
      mobileNumber: payload.mobileNumber,
    };
  }
}