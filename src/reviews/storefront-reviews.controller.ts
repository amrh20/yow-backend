import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentCustomer } from '../storefront/decorators/current-customer.decorator';
import { CustomerJwtAuthGuard } from '../storefront/guards/customer-jwt-auth.guard';
import { OptionalCustomerJwtAuthGuard } from '../storefront/guards/optional-customer-jwt-auth.guard';
import type { AuthenticatedCustomer } from '../storefront-auth/strategies/customer-jwt.strategy';
import { CreateReviewDto } from './dto/create-review.dto';
import { ListProductReviewsQueryDto } from './dto/list-product-reviews-query.dto';
import { ReviewsService } from './reviews.service';

@Controller('store')
export class StorefrontReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('products/:productId/reviews')
  @UseGuards(OptionalCustomerJwtAuthGuard)
  listProductReviews(
    @Param('productId') productId: string,
    @Query() query: ListProductReviewsQueryDto,
    @CurrentCustomer() customer?: AuthenticatedCustomer | null,
  ) {
    return this.reviewsService.listProductReviews(
      productId,
      query,
      customer?.customerId,
    );
  }

  @Post('reviews')
  @UseGuards(CustomerJwtAuthGuard)
  create(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.create(customer.customerId, dto);
  }
}
