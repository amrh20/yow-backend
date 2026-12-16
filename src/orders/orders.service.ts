import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import {
  PaginationQueryDto,
  resolvePagination,
} from '../common/dto/pagination-query.dto';
import { FulfillmentType } from '../common/enums/fulfillment-type.enum';
import { OrderChannel, OrderSource } from '../common/enums/order-channel.enum';
import { OrderPaymentMethod } from '../common/enums/order-payment-method.enum';
import { OrderStatus } from '../common/enums/order-status.enum';
import { ChannelStockKey } from '../common/stock';
import { mapToRecord } from '../common/utils/map-record';
import { roundMoney } from '../common/utils/money';
import { isDuplicateKeyError } from '../common/utils/mongo';
import { parseObjectId } from '../common/utils/object-id';
import { CustomersService } from '../customers/customers.service';
import { EventsGateway } from '../events/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { Coupon, CouponDocument } from '../coupons/schemas/coupon.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import {
  CreateManualOrderDto,
  CreateManualOrderItemDto,
} from './dto/create-manual-order.dto';
import { OrderReportQueryDto } from './dto/order-report-query.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import {
  ORDER_CHANNEL_STOCK_KEY,
  toOrderChannel,
  toOrderSource,
} from './order-labels';
import { Order, OrderDocument, OrderItem } from './schemas/order.schema';

interface PreparedItem {
  productId: Types.ObjectId;
  combinationId: Types.ObjectId | null;
  productName: string;
  sku: string;
  variantName: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  total: number;
  fulfillmentType: FulfillmentType;
  channelKey: ChannelStockKey;
}

const REPORT_CHANNEL: Record<
  Exclude<NonNullable<OrderReportQueryDto['channel']>, 'all'>,
  OrderChannel
> = {
  yow: OrderChannel.Yow,
  amazon: OrderChannel.Amazon,
  noon: OrderChannel.Noon,
  jumia: OrderChannel.Jumia,
};

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    @InjectModel(Coupon.name)
    private readonly couponModel: Model<CouponDocument>,
    private readonly customersService: CustomersService,
    private readonly eventsGateway: EventsGateway,
    private readonly notificationsService: NotificationsService,
  ) {}

  async createFromStorefront(input: {
    customerName: string;
    phone: string;
    address: string;
    latitude?: number;
    longitude?: number;
    customerId?: string;
    lines: Array<{
      productId: string;
      combinationId: string | null;
      productName: string;
      sku: string;
      variantName: string;
      quantity: number;
      unitPrice: number;
    }>;
    appliedCoupon?: string | null;
    discountAmount?: number;
  }) {
    if (input.lines.length === 0) {
      throw new BadRequestException('Order must include at least one item');
    }

    const channel = OrderChannel.Yow;
    const source = OrderSource.Yow;
    const channelKey = ORDER_CHANNEL_STOCK_KEY[channel];

    const products = await this.productModel
      .find({
        _id: {
          $in: [...new Set(input.lines.map((line) => line.productId))].map(
            (productId) => parseObjectId(productId, 'productId'),
          ),
        },
      })
      .exec();
    const productsById = new Map(
      products.map((product) => [product.id, product]),
    );

    const items: PreparedItem[] = input.lines.map((line) => {
      const product = productsById.get(line.productId);
      if (!product) {
        throw new BadRequestException('Product not found');
      }

      let combinationId: Types.ObjectId | null = null;
      if (line.combinationId) {
        const combination = product.combinations.find(
          (entry) => String(entry._id) === line.combinationId,
        );
        if (!combination?._id) {
          throw new BadRequestException(
            `Combination not found for ${product.name}`,
          );
        }
        combinationId = combination._id;
      } else if (product.variants.length > 0) {
        const fallback = product.combinations.find(
          (entry) => entry.isAvailable && entry._id,
        );
        if (!fallback?._id) {
          throw new BadRequestException(
            `combinationId is required for ${product.name}`,
          );
        }
        combinationId = fallback._id;
      }

      return {
        productId: product._id,
        combinationId,
        productName: line.productName,
        sku: line.sku,
        variantName: line.variantName,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        costPrice: this.resolveCostPrice(product, combinationId),
        total: roundMoney(line.quantity * line.unitPrice),
        fulfillmentType: product.fulfillmentType,
        channelKey,
      };
    });

    const applied: PreparedItem[] = [];
    try {
      for (const item of items) {
        if (item.fulfillmentType !== FulfillmentType.InHouse) {
          continue;
        }
        const decremented = await this.decrement(item);
        if (!decremented) {
          throw new BadRequestException(
            `Insufficient ${item.channelKey} stock for SKU ${item.sku}`,
          );
        }
        applied.push(item);
      }

      const subtotal = roundMoney(
        items.reduce((sum, item) => sum + item.total, 0),
      );
      const shippingFee = 50;
      const discountAmount = roundMoney(
        Math.min(Math.max(input.discountAmount ?? 0, 0), subtotal),
      );
      const appliedCoupon = input.appliedCoupon?.trim().toUpperCase() || null;
      const order = await this.insertOrder({
        date: new Date(),
        status: OrderStatus.Pending,
        channel,
        source,
        customerId: input.customerId
          ? parseObjectId(input.customerId, 'customerId')
          : undefined,
        customer: {
          name: input.customerName.trim(),
          phone: input.phone.trim(),
          email: '',
          address: input.address.trim(),
          latitude: input.latitude,
          longitude: input.longitude,
        },
        items: items.map((item) => ({
          productId: item.productId,
          combinationId: item.combinationId,
          productName: item.productName,
          sku: item.sku,
          variantName: item.variantName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          total: item.total,
          fulfillmentType: item.fulfillmentType,
        })),
        hasOnDemandItems: items.some(
          (item) => item.fulfillmentType === FulfillmentType.OnDemand,
        ),
        subtotal,
        appliedCoupon,
        discountAmount,
        shippingFee,
        total: roundMoney(subtotal - discountAmount + shippingFee),
        paymentMethod: OrderPaymentMethod.Cod,
      });
      if (appliedCoupon) {
        await this.couponModel
          .updateOne({ code: appliedCoupon }, { $inc: { usedCount: 1 } })
          .exec();
      }
      const savedOrder = this.toResponse(order);
      this.eventsGateway.server.emit('newOrderAlert', savedOrder);
      const notification = await this.notificationsService.createNewOrder({
        id: savedOrder.id,
        orderNumber: savedOrder.orderNumber,
      });
      this.eventsGateway.emitNewOrder({ order: savedOrder, notification });
      return savedOrder;
    } catch (error) {
      await this.restore(applied);
      throw error;
    }
  }

  async createManual(dto: CreateManualOrderDto) {
    const channel = toOrderChannel(dto.channel);
    const source = dto.source == null ? null : toOrderSource(dto.source);
    this.assertChannelSource(channel, source);

    const submitted = dto.items.filter((item) => item.quantity > 0);
    if (submitted.length === 0) {
      throw new BadRequestException('Order must include at least one item');
    }

    const products = await this.productModel
      .find({
        _id: {
          $in: [...new Set(submitted.map((item) => item.productId))].map((id) =>
            parseObjectId(id, 'productId'),
          ),
        },
      })
      .exec();
    const productsById = new Map(
      products.map((product) => [product.id, product]),
    );
    const channelKey = ORDER_CHANNEL_STOCK_KEY[channel];
    const items = submitted.map((item) =>
      this.prepareItem(item, productsById, channelKey),
    );

    const applied: PreparedItem[] = [];
    try {
      for (const item of items) {
        if (item.fulfillmentType !== FulfillmentType.InHouse) {
          continue;
        }
        const decremented = await this.decrement(item);
        if (!decremented) {
          throw new BadRequestException(
            `Insufficient ${item.channelKey} stock for SKU ${item.sku}`,
          );
        }
        applied.push(item);
      }

      const subtotal = roundMoney(
        items.reduce((sum, item) => sum + item.total, 0),
      );
      const shippingFee = 50;
      const order = await this.insertOrder({
        date: new Date(),
        status: OrderStatus.Pending,
        channel,
        source,
        customer: {
          name: dto.customerName.trim(),
          phone: dto.phone.trim(),
          email: '',
          address: dto.address?.trim() ?? '',
          latitude: dto.latitude,
          longitude: dto.longitude,
        },
        items: items.map((item) => ({
          productId: item.productId,
          combinationId: item.combinationId,
          productName: item.productName,
          sku: item.sku,
          variantName: item.variantName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          total: item.total,
          fulfillmentType: item.fulfillmentType,
        })),
        hasOnDemandItems: items.some(
          (item) => item.fulfillmentType === FulfillmentType.OnDemand,
        ),
        subtotal,
        appliedCoupon: null,
        discountAmount: 0,
        shippingFee,
        total: roundMoney(subtotal + shippingFee),
        paymentMethod: OrderPaymentMethod.Cod,
      });
      const savedOrder = this.toResponse(order);
      this.eventsGateway.server.emit('newOrderAlert', savedOrder);
      return savedOrder;
    } catch (error) {
      await this.restore(applied);
      throw error;
    }
  }

  async findAll(query: PaginationQueryDto) {
    const { page, pageSize, skip } = resolvePagination(query);
    const [orders, total] = await Promise.all([
      this.orderModel
        .find()
        .sort({ date: -1 })
        .skip(skip)
        .limit(pageSize)
        .exec(),
      this.orderModel.countDocuments().exec(),
    ]);

    return {
      items: orders.map((order) => this.toResponse(order)),
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: string) {
    const order = await this.orderModel
      .findById(parseObjectId(id, 'orderId'))
      .exec();
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return this.toResponse(order);
  }

  async trackGuestOrder(orderId: string, phone: string) {
    const reference = orderId.trim().replace(/^#/, '');
    const providedPhone = phone.trim();
    if (!reference || !providedPhone) {
      throw new NotFoundException('Order not found');
    }

    const order = await this.findOrderByReference(reference);
    if (!order || !(await this.phoneAllowsTracking(order, providedPhone))) {
      throw new NotFoundException('Order not found');
    }

    return this.toTrackResponse(order);
  }

  async trackCustomerOrder(customerId: string, orderId: string) {
    const reference = orderId.trim().replace(/^#/, '');
    if (!reference) {
      throw new NotFoundException('Order not found');
    }

    const order = await this.findOrderByReference(reference);
    if (!order || !order.customerId || String(order.customerId) !== customerId) {
      throw new NotFoundException('Order not found');
    }

    return this.toTrackResponse(order);
  }

  private async findOrderByReference(reference: string): Promise<OrderDocument | null> {
    const identityFilters: QueryFilter<Order>[] = [{ orderNumber: reference }];
    if (Types.ObjectId.isValid(reference)) {
      const objectId = new Types.ObjectId(reference);
      if (objectId.toString() === reference) {
        identityFilters.push({ _id: objectId });
      }
    }

    return this.orderModel.findOne({ $or: identityFilters }).exec();
  }

  private async phoneAllowsTracking(
    order: OrderDocument,
    providedPhone: string,
  ): Promise<boolean> {
    if (phonesMatch(order.customer.phone, providedPhone)) {
      return true;
    }

    if (!order.customerId) {
      return false;
    }

    try {
      const customer = await this.customersService.findById(String(order.customerId));
      return phonesMatch(customer.mobileNumber, providedPhone);
    } catch {
      return false;
    }
  }

  private async toTrackResponse(order: OrderDocument) {
    const productIds = [
      ...new Set(order.items.map((item) => String(item.productId))),
    ].map((id) => parseObjectId(id, 'productId'));
    const products = await this.productModel.find({ _id: { $in: productIds } }).exec();
    const thumbnailByProductId = new Map(
      products.map((product) => [
        product.id,
        product.media.find((entry) => entry.isThumbnail)?.url ??
          product.media[0]?.url ??
          '',
      ]),
    );

    return {
      id: order.id,
      orderReference: order.orderNumber,
      orderNumber: order.orderNumber,
      status: order.status,
      subtotal: order.subtotal,
      shipping: order.shippingFee,
      total: order.total,
      paymentMethod: order.paymentMethod ?? OrderPaymentMethod.Cod,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        productId: String(item.productId),
        productName: item.productName,
        quantity: item.quantity,
        thumbnail: thumbnailByProductId.get(String(item.productId)) ?? '',
        unitPrice: item.unitPrice,
        lineTotal: item.total,
        finalPrice: item.total,
      })),
    };
  }

  async updateOrder(id: string, dto: UpdateOrderDto) {
    const order = await this.orderModel
      .findById(parseObjectId(id, 'orderId'))
      .exec();
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const previousStatus = order.status;
    const previousChannel = order.channel;
    const previousChannelKey = ORDER_CHANNEL_STOCK_KEY[previousChannel];

    let channel = previousChannel;
    let source = order.source;
    if (dto.channel !== undefined) {
      channel = toOrderChannel(dto.channel);
    }
    if (dto.source !== undefined) {
      source = dto.source == null ? null : toOrderSource(dto.source);
    } else if (dto.channel !== undefined && channel !== OrderChannel.Yow) {
      source = null;
    }
    this.assertChannelSource(channel, source);

    if (dto.customerName !== undefined) {
      order.customer.name = dto.customerName.trim();
    }
    if (dto.phone !== undefined) {
      order.customer.phone = dto.phone.trim();
    }
    if (dto.address !== undefined) {
      order.customer.address = dto.address.trim();
    }
    if (
      dto.customerName !== undefined ||
      dto.phone !== undefined ||
      dto.address !== undefined
    ) {
      order.markModified('customer');
    }

    if (dto.channel !== undefined) {
      order.channel = channel;
    }
    if (
      dto.source !== undefined ||
      (dto.channel !== undefined && channel !== OrderChannel.Yow)
    ) {
      order.source = source;
    }

    if (dto.status !== undefined) {
      order.status = dto.status;
    }

    const stockChannelKey = ORDER_CHANNEL_STOCK_KEY[channel];

    if (dto.items !== undefined) {
      const submitted = dto.items.filter((item) => item.quantity > 0);
      if (submitted.length === 0) {
        throw new BadRequestException('Order must include at least one item');
      }

      const oldInHouse = order.items
        .filter((item) => item.fulfillmentType === FulfillmentType.InHouse)
        .map((item) =>
          this.orderLineToPrepared(item, previousChannelKey),
        );

      await this.restore(oldInHouse);

      const products = await this.productModel
        .find({
          _id: {
            $in: [...new Set(submitted.map((item) => item.productId))].map(
              (productId) => parseObjectId(productId, 'productId'),
            ),
          },
        })
        .exec();
      const productsById = new Map(
        products.map((product) => [product.id, product]),
      );
      const preparedItems = submitted.map((item) =>
        this.prepareItem(item, productsById, stockChannelKey),
      );

      const appliedNew: PreparedItem[] = [];
      try {
        for (const item of preparedItems) {
          if (item.fulfillmentType !== FulfillmentType.InHouse) {
            continue;
          }
          const decremented = await this.decrement(item);
          if (!decremented) {
            throw new BadRequestException(
              `Insufficient ${item.channelKey} stock for SKU ${item.sku}`,
            );
          }
          appliedNew.push(item);
        }

        order.items = preparedItems.map((item) => ({
          productId: item.productId,
          combinationId: item.combinationId,
          productName: item.productName,
          sku: item.sku,
          variantName: item.variantName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          total: item.total,
          fulfillmentType: item.fulfillmentType,
        }));
        order.markModified('items');
        order.hasOnDemandItems = preparedItems.some(
          (item) => item.fulfillmentType === FulfillmentType.OnDemand,
        );

        const subtotal = roundMoney(
          preparedItems.reduce((sum, item) => sum + item.total, 0),
        );
        order.subtotal = subtotal;
        order.total = roundMoney(subtotal + order.shippingFee);
      } catch (error) {
        await this.restore(appliedNew);
        await this.reserve(oldInHouse);
        throw error;
      }
    }

    await order.save();
    const response = this.toResponse(order);
    if (dto.status !== undefined && response.status !== previousStatus) {
      this.eventsGateway.server.emit('orderStatusUpdated', {
        orderId: response.id,
        orderNumber: response.orderNumber,
        status: response.status,
      });
    }
    return response;
  }

  async report(query: OrderReportQueryDto) {
    const filter = this.reportFilter(query);
    const orders = await this.orderModel.find(filter).sort({ date: -1 }).exec();
    const validOrders = orders.filter(
      (order) => order.status === OrderStatus.Delivered,
    );
    const totalOrders = validOrders.length;
    const totalSales = roundMoney(
      validOrders.reduce((sum, order) => sum + order.total, 0),
    );
    const productIds = [
      ...new Set(
        validOrders.flatMap((order) =>
          order.items.map((item) => String(item.productId)),
        ),
      ),
    ].map((id) => parseObjectId(id, 'productId'));
    const products = await this.productModel.find({ _id: { $in: productIds } }).exec();
    const productsById = new Map(
      products.map((product) => [product.id, product]),
    );
    const totalProfit = roundMoney(
      validOrders.reduce(
        (sum, order) => sum + this.computeOrderProfit(order.items, productsById),
        0,
      ),
    );
    const averageOrderValue =
      totalOrders === 0 ? 0 : roundMoney(totalSales / totalOrders);

    return {
      items: orders.map((order) => this.toResponse(order)),
      totalOrders,
      totalSales,
      totalProfit,
      averageOrderValue,
    };
  }

  private assertChannelSource(
    channel: OrderChannel,
    source: ReturnType<typeof toOrderSource> | null,
  ): void {
    if (channel === OrderChannel.Yow && !source) {
      throw new BadRequestException('source is required when channel is Yow');
    }
    if (channel !== OrderChannel.Yow && source) {
      throw new BadRequestException(
        'source must be empty unless channel is Yow',
      );
    }
  }

  private orderLineToPrepared(
    item: OrderItem,
    channelKey: ChannelStockKey,
  ): PreparedItem {
    return {
      productId: item.productId,
      combinationId: item.combinationId,
      productName: item.productName,
      sku: item.sku,
      variantName: item.variantName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      costPrice: item.costPrice ?? 0,
      total: item.total,
      fulfillmentType: item.fulfillmentType,
      channelKey,
    };
  }

  private async reserve(items: PreparedItem[]): Promise<void> {
    for (const item of items) {
      const decremented = await this.decrement(item);
      if (!decremented) {
        throw new BadRequestException(
          `Insufficient ${item.channelKey} stock for SKU ${item.sku}`,
        );
      }
    }
  }

  private prepareItem(
    item: CreateManualOrderItemDto,
    productsById: Map<string, ProductDocument>,
    channelKey: ChannelStockKey,
  ): PreparedItem {
    const product = productsById.get(item.productId);
    if (!product) {
      throw new BadRequestException('Product not found');
    }
    if (item.fulfillmentType !== product.fulfillmentType) {
      throw new BadRequestException(
        `Fulfillment type does not match ${product.name}`,
      );
    }

    const hasVariants = product.variants.length > 0;
    let combinationId: Types.ObjectId | null = null;
    let variantName = item.variantName?.trim() ?? '';

    if (!hasVariants) {
      if (item.combinationId) {
        throw new BadRequestException(`${product.name} has no variants`);
      }
      if (item.sku !== product.sku) {
        throw new BadRequestException(`SKU does not match ${product.name}`);
      }
    } else {
      if (!item.combinationId) {
        throw new BadRequestException(
          `combinationId is required for ${product.name}`,
        );
      }
      const combination = product.combinations.find(
        (entry) => String(entry._id) === item.combinationId,
      );
      if (!combination) {
        throw new BadRequestException(
          `Combination not found for ${product.name}`,
        );
      }
      if ((combination.sku ?? '') !== (item.sku ?? '')) {
        throw new BadRequestException(
          `SKU does not match the selected combination`,
        );
      }
      if (!combination._id) {
        throw new BadRequestException(
          `Combination not found for ${product.name}`,
        );
      }
      combinationId = combination._id;
      if (!variantName) {
        const mapping = mapToRecord(combination.skuMapping);
        variantName = product.variants
          .map((group) => mapping[group.name])
          .filter((label): label is string => Boolean(label))
          .join(' / ');
      }
    }

    return {
      productId: product._id,
      combinationId,
      productName: item.productName,
      sku: item.sku,
      variantName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      costPrice: this.resolveCostPrice(product, combinationId),
      total: roundMoney(item.quantity * item.unitPrice),
      fulfillmentType: product.fulfillmentType,
      channelKey,
    };
  }

  private resolveCostPrice(
    product: ProductDocument,
    combinationId: Types.ObjectId | null,
  ): number {
    if (combinationId) {
      const combination = product.combinations.find(
        (entry) => entry._id && entry._id.equals(combinationId),
      );
      if (!combination) {
        throw new BadRequestException(
          `Combination not found for ${product.name}`,
        );
      }
      return combination.costPrice;
    }
    return product.costPrice;
  }

  private computeOrderProfit(
    items: OrderItem[],
    productsById: Map<string, ProductDocument>,
  ): number {
    return items.reduce((sum, item) => {
      const costPrice = this.effectiveCostPriceForReport(item, productsById);
      return sum + (item.unitPrice - costPrice) * item.quantity;
    }, 0);
  }

  private effectiveCostPriceForReport(
    item: OrderItem,
    productsById: Map<string, ProductDocument>,
  ): number {
    if (item.costPrice != null && item.costPrice > 0) {
      return item.costPrice;
    }
    const product = productsById.get(String(item.productId));
    if (!product) {
      return 0;
    }
    return this.resolveCostPriceFromProduct(product, item.combinationId);
  }

  private resolveCostPriceFromProduct(
    product: ProductDocument,
    combinationId: Types.ObjectId | null,
  ): number {
    if (combinationId) {
      const combination = product.combinations.find(
        (entry) => entry._id && entry._id.equals(combinationId),
      );
      if (combination) {
        return combination.costPrice;
      }
    }
    return product.costPrice;
  }

  private async decrement(item: PreparedItem): Promise<boolean> {
    if (item.combinationId) {
      const updated = await this.productModel
        .findOneAndUpdate(
          {
            _id: item.productId,
            combinations: {
              $elemMatch: {
                _id: item.combinationId,
                [`stock.${item.channelKey}`]: { $gte: item.quantity },
              },
            },
          },
          {
            $inc: {
              [`combinations.$.stock.${item.channelKey}`]: -item.quantity,
            },
          },
        )
        .exec();
      return updated != null;
    }

    const updated = await this.productModel
      .findOneAndUpdate(
        {
          _id: item.productId,
          [`baseStock.${item.channelKey}`]: { $gte: item.quantity },
        },
        { $inc: { [`baseStock.${item.channelKey}`]: -item.quantity } },
      )
      .exec();
    return updated != null;
  }

  private async restore(items: PreparedItem[]): Promise<void> {
    for (const item of [...items].reverse()) {
      if (item.combinationId) {
        await this.productModel
          .updateOne(
            { _id: item.productId, 'combinations._id': item.combinationId },
            {
              $inc: {
                [`combinations.$.stock.${item.channelKey}`]: item.quantity,
              },
            },
          )
          .exec();
        continue;
      }

      await this.productModel
        .updateOne(
          { _id: item.productId },
          { $inc: { [`baseStock.${item.channelKey}`]: item.quantity } },
        )
        .exec();
    }
  }

  private async insertOrder(
    payload: Omit<Order, 'orderNumber'>,
  ): Promise<OrderDocument> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        return await this.orderModel.create({
          ...payload,
          orderNumber: this.generateOrderNumber(),
        });
      } catch (error) {
        if (isDuplicateKeyError(error) && attempt < 4) {
          continue;
        }
        if (isDuplicateKeyError(error)) {
          throw new ConflictException('Could not allocate an order number');
        }
        throw error;
      }
    }

    throw new ConflictException('Could not allocate an order number');
  }

  private generateOrderNumber(now = new Date()): string {
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');
    const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `YOW-${year}${month}${day}-${suffix}`;
  }

  private reportFilter(query: OrderReportQueryDto): QueryFilter<Order> {
    const filter: QueryFilter<Order> = {};
    if (query.from || query.to) {
      const date: { $gte?: Date; $lte?: Date } = {};
      if (query.from) {
        date.$gte = rangeStart(query.from);
      }
      if (query.to) {
        date.$lte = rangeEnd(query.to);
      }
      if (date.$gte && date.$lte && date.$gte > date.$lte) {
        throw new BadRequestException('from must be before to');
      }
      filter.date = date;
    }

    const channel = query.channel ?? 'all';
    if (channel !== 'all') {
      filter.channel = REPORT_CHANNEL[channel];
    }
    if (channel === 'yow' && query.source) {
      filter.source = toOrderSource(query.source);
    }
    return filter;
  }

  private toResponse(order: OrderDocument) {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      date: order.date,
      status: order.status,
      channel: order.channel,
      source: order.source,
      customerId: order.customerId ? String(order.customerId) : null,
      customer: {
        name: order.customer.name,
        phone: order.customer.phone,
        email: order.customer.email,
        address: order.customer.address,
        latitude: order.customer.latitude ?? null,
        longitude: order.customer.longitude ?? null,
      },
      items: order.items.map((item) => ({
        id: String(item._id),
        productId: String(item.productId),
        combinationId: item.combinationId ? String(item.combinationId) : null,
        productName: item.productName,
        sku: item.sku,
        variantName: item.variantName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        costPrice: item.costPrice ?? 0,
        total: item.total,
        fulfillmentType: item.fulfillmentType,
      })),
      hasOnDemandItems: order.items.some(
        (item) => item.fulfillmentType === FulfillmentType.OnDemand,
      ),
      subtotal: order.subtotal,
      appliedCoupon: order.appliedCoupon ?? null,
      discountAmount: order.discountAmount ?? 0,
      shippingFee: order.shippingFee,
      total: order.total,
      paymentMethod: order.paymentMethod ?? OrderPaymentMethod.Cod,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }
}

function phonesMatch(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = digitsOnly(left);
  const b = digitsOnly(right);
  if (!a || !b) {
    return false;
  }
  if (a === b) {
    return true;
  }
  // Compare national numbers when one side includes a country code (e.g. 20…).
  const aTail = a.length > 10 ? a.slice(-10) : a;
  const bTail = b.length > 10 ? b.slice(-10) : b;
  return aTail === bTail;
}

function digitsOnly(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

function rangeStart(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  return new Date(value);
}

function rangeEnd(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T23:59:59.999Z`);
  }
  return new Date(value);
}
