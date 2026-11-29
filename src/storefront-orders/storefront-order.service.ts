import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OrderStatus } from '../common/enums/order-status.enum';
import { parseObjectId } from '../common/utils/object-id';
import { OrdersService } from '../orders/orders.service';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { ReviewsService } from '../reviews/reviews.service';

const CLOSED_STATUSES = [OrderStatus.Delivered, OrderStatus.Cancelled];

@Injectable()
export class StorefrontOrderService {
  constructor(
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument>,
    private readonly ordersService: OrdersService,
    private readonly reviewsService: ReviewsService,
  ) {}

  async listForCustomer(customerId: string) {
    const orders = await this.orderModel
      .find({ customerId: parseObjectId(customerId, 'customerId') })
      .sort({ createdAt: -1 })
      .exec();

    return orders.map((order) => ({
      id: order.id,
      _id: order.id,
      trackOrderId: order.orderNumber,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      total: order.total,
      status: order.status,
      phone: order.customer.phone,
    }));
  }

  findActive(customerId: string): Promise<OrderDocument | null> {
    return this.orderModel
      .findOne({
        customerId: parseObjectId(customerId, 'customerId'),
        status: { $nin: CLOSED_STATUSES },
      })
      .sort({ createdAt: -1 })
      .exec();
  }

  async trackMine(customerId: string, orderId: string) {
    const order = await this.ordersService.trackCustomerOrder(
      customerId,
      orderId,
    );
    const productIds = [
      ...new Set(order.items.map((item) => item.productId)),
    ];
    const reviewsByProduct = await this.reviewsService.findReviewsForProducts(
      customerId,
      productIds,
    );

    return {
      ...order,
      items: order.items.map((item) => {
        const review = reviewsByProduct.get(item.productId);
        return {
          ...item,
          isReviewed: Boolean(review),
          ...(review ? { review } : {}),
        };
      }),
    };
  }
}
