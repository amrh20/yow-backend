import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import { resolvePagination } from '../common/dto/pagination-query.dto';
import { OrderStatus } from '../common/enums/order-status.enum';
import { isDuplicateKeyError } from '../common/utils/mongo';
import { parseObjectId } from '../common/utils/object-id';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import {
  Product,
  ProductDocument,
} from '../products/schemas/product.schema';
import { CreateReviewDto } from './dto/create-review.dto';
import { ListAdminReviewsQueryDto } from './dto/list-admin-reviews-query.dto';
import { ListProductReviewsQueryDto } from './dto/list-product-reviews-query.dto';
import { Review, ReviewDocument } from './schemas/review.schema';

export interface ReviewResponse {
  id: string;
  productId: string;
  customerId: string;
  customerName: string;
  orderId: string;
  rating: number;
  comment: string;
  isVisible: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductRatingStats {
  averageRating: number;
  reviewsCount: number;
  commentsCount: number;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name)
    private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument>,
  ) {}

  async recalculateProductRating(
    productId: string | Types.ObjectId,
  ): Promise<ProductRatingStats> {
    const id =
      typeof productId === 'string'
        ? parseObjectId(productId, 'productId')
        : productId;

    const [stats] = await this.reviewModel
      .aggregate<{
        averageRating: number;
        reviewsCount: number;
        commentsCount: number;
      }>([
        { $match: { product: id, isVisible: true } },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
            reviewsCount: { $sum: 1 },
            commentsCount: {
              $sum: {
                $cond: [
                  {
                    $gt: [
                      {
                        $strLenCP: {
                          $trim: { input: { $ifNull: ['$comment', ''] } },
                        },
                      },
                      0,
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ])
      .exec();

    const averageRating = stats
      ? Math.round(stats.averageRating * 10) / 10
      : 0;
    const reviewsCount = stats?.reviewsCount ?? 0;
    const commentsCount = stats?.commentsCount ?? 0;

    await this.productModel
      .findByIdAndUpdate(id, {
        $set: { averageRating, reviewsCount, commentsCount },
      })
      .exec();

    return { averageRating, reviewsCount, commentsCount };
  }

  async listProductReviews(
    productId: string,
    query: ListProductReviewsQueryDto,
    customerId?: string,
  ) {
    const productObjectId = parseObjectId(productId, 'productId');
    const product = await this.productModel
      .findById(productObjectId)
      .select('averageRating reviewsCount commentsCount')
      .exec();
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const { page, pageSize, skip } = resolvePagination(query);
    const filter: QueryFilter<Review> = {
      product: productObjectId,
      isVisible: true,
    };

    const [reviews, total, ratingGroups] = await Promise.all([
      this.reviewModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .populate('customer', 'fullName')
        .exec(),
      this.reviewModel.countDocuments(filter).exec(),
      this.reviewModel
        .aggregate<{ _id: number; count: number }>([
          { $match: filter },
          { $group: { _id: '$rating', count: { $sum: 1 } } },
        ])
        .exec(),
    ]);

    const ratingBreakdown: Record<string, number> = {
      '5': 0,
      '4': 0,
      '3': 0,
      '2': 0,
      '1': 0,
    };
    for (const group of ratingGroups) {
      ratingBreakdown[String(group._id)] = group.count;
    }

    const response: {
      items: ReviewResponse[];
      total: number;
      page: number;
      pageSize: number;
      averageRating: number;
      reviewsCount: number;
      commentsCount: number;
      ratingBreakdown: Record<string, number>;
      canReview?: boolean;
      eligibleOrderId?: string | null;
      myReview?: ReviewResponse | null;
    } = {
      items: reviews.map((review) => this.toResponse(review)),
      total,
      page,
      pageSize,
      averageRating: product.averageRating ?? 0,
      reviewsCount: product.reviewsCount ?? 0,
      commentsCount: product.commentsCount ?? 0,
      ratingBreakdown,
    };

    if (customerId) {
      const customerContext = await this.resolveCustomerReviewContext(
        customerId,
        productObjectId,
      );
      response.canReview = customerContext.canReview;
      response.eligibleOrderId = customerContext.eligibleOrderId;
      response.myReview = customerContext.myReview;
    }

    return response;
  }

  async create(customerId: string, dto: CreateReviewDto): Promise<ReviewResponse> {
    const productObjectId = parseObjectId(dto.productId, 'productId');
    const customerObjectId = parseObjectId(customerId, 'customerId');

    const product = await this.productModel.exists({ _id: productObjectId }).exec();
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const existing = await this.reviewModel
      .exists({ product: productObjectId, customer: customerObjectId })
      .exec();
    if (existing) {
      throw new ConflictException('You have already reviewed this product');
    }

    const order = await this.findEligibleDeliveredOrder(
      customerObjectId,
      productObjectId,
      dto.orderId,
    );

    try {
      const review = await this.reviewModel.create({
        product: productObjectId,
        customer: customerObjectId,
        order: order._id,
        rating: dto.rating,
        comment: dto.comment?.trim() ?? '',
        isVisible: true,
      });

      await this.recalculateProductRating(productObjectId);

      const populated = await this.reviewModel
        .findById(review._id)
        .populate('customer', 'fullName')
        .exec();
      return this.toResponse(populated ?? review);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('You have already reviewed this product');
      }
      throw error;
    }
  }

  async findReviewsForProducts(
    customerId: string,
    productIds: string[],
  ): Promise<Map<string, { rating: number; comment: string }>> {
    if (productIds.length === 0) {
      return new Map();
    }

    const reviews = await this.reviewModel
      .find({
        customer: parseObjectId(customerId, 'customerId'),
        product: {
          $in: productIds.map((id) => parseObjectId(id, 'productId')),
        },
      })
      .select('product rating comment')
      .exec();

    return new Map(
      reviews.map((review) => [
        String(review.product),
        { rating: review.rating, comment: review.comment },
      ]),
    );
  }

  async findAllAdmin(query: ListAdminReviewsQueryDto) {
    const { page, pageSize, skip } = resolvePagination(query);
    const filter: QueryFilter<Review> = {};

    if (query.productId) {
      filter.product = parseObjectId(query.productId, 'productId');
    }
    if (query.rating != null) {
      filter.rating = query.rating;
    }
    if (query.isVisible != null) {
      filter.isVisible = query.isVisible;
    }
    if (query.search) {
      filter.comment = {
        $regex: escapeRegex(query.search),
        $options: 'i',
      };
    }

    const [reviews, total] = await Promise.all([
      this.reviewModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .populate('product', 'name')
        .populate('customer', 'fullName')
        .exec(),
      this.reviewModel.countDocuments(filter).exec(),
    ]);

    return {
      items: reviews.map((review) => this.toAdminResponse(review)),
      total,
      page,
      pageSize,
    };
  }

  async updateVisibility(
    id: string,
    isVisible: boolean,
  ): Promise<ReturnType<ReviewsService['toAdminResponse']>> {
    const review = await this.reviewModel
      .findByIdAndUpdate(
        parseObjectId(id, 'reviewId'),
        { $set: { isVisible } },
        { new: true },
      )
      .exec();
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    await this.recalculateProductRating(review.product);

    const populated = await this.reviewModel
      .findById(review._id)
      .populate('product', 'name')
      .populate('customer', 'fullName')
      .exec();
    return this.toAdminResponse(populated ?? review);
  }

  async remove(id: string): Promise<{ id: string }> {
    const review = await this.reviewModel
      .findByIdAndDelete(parseObjectId(id, 'reviewId'))
      .exec();
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    await this.recalculateProductRating(review.product);
    return { id: review.id };
  }

  private async resolveCustomerReviewContext(
    customerId: string,
    productObjectId: Types.ObjectId,
  ) {
    const customerObjectId = parseObjectId(customerId, 'customerId');
    const myReviewDoc = await this.reviewModel
      .findOne({ product: productObjectId, customer: customerObjectId })
      .populate('customer', 'fullName')
      .exec();

    const myReview = myReviewDoc ? this.toResponse(myReviewDoc) : null;
    if (myReview) {
      return {
        canReview: false,
        eligibleOrderId: null as string | null,
        myReview,
      };
    }

    const eligibleOrder = await this.orderModel
      .findOne({
        customerId: customerObjectId,
        status: OrderStatus.Delivered,
        'items.productId': productObjectId,
      })
      .sort({ createdAt: -1 })
      .select('_id')
      .exec();

    return {
      canReview: Boolean(eligibleOrder),
      eligibleOrderId: eligibleOrder ? String(eligibleOrder._id) : null,
      myReview: null,
    };
  }

  private async findEligibleDeliveredOrder(
    customerObjectId: Types.ObjectId,
    productObjectId: Types.ObjectId,
    orderId?: string,
  ): Promise<OrderDocument> {
    if (orderId) {
      const order = await this.orderModel
        .findById(parseObjectId(orderId, 'orderId'))
        .exec();
      if (
        !order ||
        !order.customerId ||
        String(order.customerId) !== String(customerObjectId)
      ) {
        throw new BadRequestException(
          'Order not found or does not belong to this customer',
        );
      }
      if (order.status !== OrderStatus.Delivered) {
        throw new BadRequestException(
          'Only delivered orders can be reviewed',
        );
      }
      const containsProduct = order.items.some(
        (item) => String(item.productId) === String(productObjectId),
      );
      if (!containsProduct) {
        throw new BadRequestException(
          'Order does not contain this product',
        );
      }
      return order;
    }

    const order = await this.orderModel
      .findOne({
        customerId: customerObjectId,
        status: OrderStatus.Delivered,
        'items.productId': productObjectId,
      })
      .sort({ createdAt: -1 })
      .exec();
    if (!order) {
      throw new BadRequestException(
        'You can only review products from delivered orders',
      );
    }
    return order;
  }

  private toResponse(review: ReviewDocument): ReviewResponse {
    return {
      id: review.id,
      productId: refId(review.product),
      customerId: refId(review.customer),
      customerName: populatedName(review.customer, 'fullName'),
      orderId: refId(review.order),
      rating: review.rating,
      comment: review.comment ?? '',
      isVisible: review.isVisible,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  private toAdminResponse(review: ReviewDocument) {
    return {
      ...this.toResponse(review),
      productName: populatedName(review.product, 'name'),
    };
  }
}

function refId(value: unknown): string {
  if (value && typeof value === 'object' && '_id' in value) {
    return String((value as { _id: unknown })._id);
  }
  return String(value);
}

function populatedName(value: unknown, field: string): string {
  if (value && typeof value === 'object' && field in value) {
    const name = (value as Record<string, unknown>)[field];
    return typeof name === 'string' ? name : '';
  }
  return '';
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
