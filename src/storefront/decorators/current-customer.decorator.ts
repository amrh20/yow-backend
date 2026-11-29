import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedCustomer } from '../../storefront-auth/strategies/customer-jwt.strategy';

export const CurrentCustomer = createParamDecorator(
  (
    _data: unknown,
    ctx: ExecutionContext,
  ): AuthenticatedCustomer | null | undefined => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedCustomer | null }>();
    return request.user;
  },
);