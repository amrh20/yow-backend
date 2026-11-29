import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { hashToken, tokenHashesMatch } from '../common/utils/token-hash';
import { UserDocument } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { JwtPayload } from './strategies/jwt.strategy';

interface RefreshJwtPayload extends JwtPayload {
  tokenUse?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async validateUser(
    email: string,
    password: string,
  ): Promise<UserDocument | null> {
    const user = await this.usersService.findByEmailWithPassword(email);
    if (!user) {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return null;
    }

    return user;
  }

  async login(user: UserDocument): Promise<AuthTokens> {
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const user = await this.usersService.findByIdWithRefreshToken(payload.sub);
    if (!user || !tokenHashesMatch(refreshToken, user.refreshTokenHash)) {
      throw new UnauthorizedException();
    }
    return this.issueTokens(user);
  }

  async logout(userId: string): Promise<{ success: true }> {
    await this.usersService.setRefreshTokenHash(userId, null);
    return { success: true };
  }

  private async issueTokens(user: UserDocument): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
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
    await this.usersService.setRefreshTokenHash(user.id, hashToken(refreshToken));
    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(
    refreshToken: string,
  ): Promise<RefreshJwtPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<RefreshJwtPayload>(
        refreshToken,
        { secret: this.refreshSecret() },
      );
      if (payload.tokenUse !== 'refresh' || !payload.sub) {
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
      this.configService.get<string>('JWT_REFRESH_SECRET') ??
      this.accessSecret()
    );
  }

  private accessExpiresIn(): JwtSignOptions['expiresIn'] {
    return this.configService.get<string>(
      'JWT_ACCESS_EXPIRES_IN',
      '15m',
    ) as JwtSignOptions['expiresIn'];
  }

  private refreshExpiresIn(): JwtSignOptions['expiresIn'] {
    return this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
      '30d',
    ) as JwtSignOptions['expiresIn'];
  }
}
