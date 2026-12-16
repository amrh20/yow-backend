import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { hashToken, tokenHashesMatch } from '../common/utils/token-hash';
import {
  CustomersService,
  PublicCustomer,
} from '../customers/customers.service';
import { CustomerDocument } from '../customers/schemas/customer.schema';
import { CustomerJwtPayload } from './strategies/customer-jwt.strategy';

interface CustomerRefreshPayload extends CustomerJwtPayload {
  tokenUse?: string;
}

export interface CustomerAuthResult {
  accessToken: string;
  refreshToken: string;
  customer: PublicCustomer;
}

@Injectable()
export class StorefrontAuthService {
  constructor(
    private readonly customersService: CustomersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(
    fullName: string,
    mobileNumber: string,
    password: string,
  ): Promise<CustomerAuthResult> {
    const customer = await this.customersService.register(
      fullName,
      mobileNumber,
      password,
    );
    return this.issueTokens(customer);
  }

  async login(
    mobileNumber: string,
    password: string,
  ): Promise<CustomerAuthResult> {
    const customer =
      await this.customersService.findByMobileWithPassword(mobileNumber);
    if (
      !customer ||
      !(await this.customersService.validatePassword(customer, password))
    ) {
      throw new UnauthorizedException('Invalid mobile number or password');
    }
    this.customersService.assertNotBlocked(customer);
    return this.issueTokens(customer);
  }

  async refresh(refreshToken: string): Promise<CustomerAuthResult> {
    const payload = await this.verifyRefreshToken(refreshToken);
    let customer: CustomerDocument | null = null;
    try {
      customer = await this.customersService.findByIdWithRefreshToken(
        payload.sub,
      );
    } catch {
      throw new UnauthorizedException();
    }
    if (!customer || !tokenHashesMatch(refreshToken, customer.refreshTokenHash)) {
      throw new UnauthorizedException();
    }
    this.customersService.assertNotBlocked(customer);
    return this.issueTokens(customer);
  }

  async logout(customerId: string): Promise<{ success: true }> {
    await this.customersService.setRefreshTokenHash(customerId, null);
    return { success: true };
  }

  forgotPassword(mobileNumber: string): { message: string } {
    void mobileNumber;
    return {
      message:
        'If this mobile number is registered, an OTP has been sent (mock).',
    };
  }

  private async issueTokens(
    customer: CustomerDocument,
  ): Promise<CustomerAuthResult> {
    const payload: CustomerJwtPayload = {
      sub: customer.id,
      mobileNumber: customer.mobileNumber,
      type: 'customer',
    };
    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.accessSecret(),
      expiresIn: this.accessExpiresIn(),
    });
    const refreshToken = await this.jwtService.signAsync(
      { ...payload, tokenUse: 'refresh' },
      {
        secret: this.refreshSecret(),
        expiresIn: this.refreshExpiresIn(),
      },
    );
    await this.customersService.setRefreshTokenHash(
      customer.id,
      hashToken(refreshToken),
    );
    return {
      accessToken,
      refreshToken,
      customer: this.customersService.toPublicCustomer(customer),
    };
  }

  private async verifyRefreshToken(
    refreshToken: string,
  ): Promise<CustomerRefreshPayload> {
    try {
      const payload =
        await this.jwtService.verifyAsync<CustomerRefreshPayload>(
          refreshToken,
          { secret: this.refreshSecret() },
        );
      if (
        payload.tokenUse !== 'refresh' ||
        payload.type !== 'customer' ||
        !payload.sub
      ) {
        throw new UnauthorizedException();
      }
      return payload;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException();
    }
  }

  private accessSecret(): string {
    return this.configService.getOrThrow<string>('JWT_SECRET');
  }

  private refreshSecret(): string {
    return (
      this.configService.get<string>('CUSTOMER_JWT_REFRESH_SECRET') ??
      this.configService.get<string>('JWT_REFRESH_SECRET') ??
      this.accessSecret()
    );
  }

  private accessExpiresIn(): JwtSignOptions['expiresIn'] {
    return (
      this.configService.get<string>('CUSTOMER_JWT_ACCESS_EXPIRES_IN') ??
      this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m')
    ) as JwtSignOptions['expiresIn'];
  }

  private refreshExpiresIn(): JwtSignOptions['expiresIn'] {
    return (
      this.configService.get<string>('CUSTOMER_JWT_REFRESH_EXPIRES_IN') ??
      this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '30d')
    ) as JwtSignOptions['expiresIn'];
  }
}
