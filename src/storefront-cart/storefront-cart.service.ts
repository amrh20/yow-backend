import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CustomersService } from '../customers/customers.service';
import {
  Coupon,
  CouponDocument,
  DiscountType,
} from '../coupons/schemas/coupon.schema';
import {
  CartItem,
  CustomerDocument,
} from '../customers/schemas/customer.schema';
import { mapToRecord } from '../common/utils/map-record';
import { parseObjectId } from '../common/utils/object-id';
import { resolvePromotionPrice } from '../common/utils/product-discount';
import { roundMoney } from '../common/utils/money';
import { OrdersService } from '../orders/orders.service';
import {
  Product,
  ProductDocument,
} from '../products/schemas/product.schema';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { CheckoutDto } from './dto/checkout.dto';
import {
  GuestCheckoutAddressFields,
  GuestCheckoutDto,
} from './dto/guest-checkout.dto';

@Injectable()
export class StorefrontCartService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    @InjectModel(Coupon.name)
    private readonly couponModel: Model<CouponDocument>,
    private readonly customersService: CustomersService,
    private readonly ordersService: OrdersService,
  ) {}

  async getCart(customerId: string) {
    const customer = await this.customersService.findById(customerId);
    return this.buildCartResponse(customer);
  }

  async addItem(customerId: string, dto: AddCartItemDto) {
    const customer = await this.customersService.findById(customerId);
    const combinationId = await this.assertCartLine(dto);
    const existing = customer.cart.find(
      (item) =>
        String(item.productId) === dto.productId &&
        (item.combinationId ? String(item.combinationId) : null) ===
          combinationId,
    );

    if (existing) {
      existing.quantity += dto.quantity;
    } else {
      customer.cart.push({
        productId: parseObjectId(dto.productId, 'productId'),
        combinationId: combinationId
          ? parseObjectId(combinationId, 'combinationId')
          : null,
        quantity: dto.quantity,
      });
    }

    customer.markModified('cart');
    await customer.save();
    return this.buildCartResponse(customer);
  }

  async removeItem(customerId: string, itemId: string) {
    const customer = await this.customersService.findById(customerId);
    parseObjectId(itemId, 'itemId');
    const index = customer.cart.findIndex(
      (item) => String(item._id) === itemId,
    );
    if (index === -1) {
      throw new NotFoundException('Cart item not found');
    }
    customer.cart.splice(index, 1);
    customer.markModified('cart');
    await customer.save();
    return this.buildCartResponse(customer);
  }

  async applyCoupon(customerId: string, couponCode: string) {
    const customer = await this.customersService.findById(customerId);
    const coupon = await this.couponModel
      .findOne({ code: couponCode.trim().toUpperCase() })
      .exec();
    this.assertCouponUsable(coupon);

    const priced = await this.priceCart(customer);
    customer.appliedCoupon = coupon!.code;
    customer.discountAmount = this.calculateDiscount(
      priced.subtotal,
      coupon!,
    );
    await customer.save();
    return this.toCartResponse(priced, customer);
  }

  async removeCoupon(customerId: string) {
    const customer = await this.customersService.findById(customerId);
    customer.appliedCoupon = null;
    customer.discountAmount = 0;
    await customer.save();
    return this.buildCartResponse(customer);
  }

  async checkout(customerId: string, dto: CheckoutDto) {
    const customer = await this.customersService.findById(customerId);
    if (customer.cart.length === 0) {
      throw new BadRequestException('Cart is empty');
    }

    if (!dto.addressId && !dto.address) {
      throw new BadRequestException(
        'Either addressId or address must be provided',
      );
    }
    if (dto.addressId && dto.address) {
      throw new BadRequestException(
        'Provide either addressId or address, not both',
      );
    }

    let shippingAddress: {
      phoneNumber: string;
      city: string;
      area?: string;
      district?: string;
      mainAddress: string;
      additionalDetails?: string;
      buildingNumber?: string;
      floor?: string;
      apartment?: string;
      postalCode?: string;
      latitude?: number;
      longitude?: number;
    };

    if (dto.addressId) {
      shippingAddress = this.customersService.getAddress(
        customer,
        dto.addressId,
      );
    } else {
      shippingAddress = dto.address!;
      if (dto.saveAddress) {
        await this.customersService.addAddress(customerId, shippingAddress);
      }
    }

    const cartView = await this.buildCartResponse(customer);
    const order = await this.ordersService.createFromStorefront({
      customerId,
      customerName: customer.fullName,
      phone: shippingAddress.phoneNumber || customer.mobileNumber,
      address: formatAddress(shippingAddress),
      latitude: dto.latitude ?? shippingAddress.latitude,
      longitude: dto.longitude ?? shippingAddress.longitude,
      lines: cartView.items.map((item) => ({
        productId: item.productId,
        combinationId: item.combinationId,
        productName: item.productName,
        sku: item.sku,
        variantName: item.variantName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
      appliedCoupon: cartView.appliedCoupon,
      discountAmount: cartView.discountAmount,
    });

    await this.customersService.clearCart(customerId);
    return order;
  }

  async guestCheckout(dto: GuestCheckoutDto) {
    if (dto.items.length === 0) {
      throw new BadRequestException('Order must include at least one item');
    }

    const productIds = [
      ...new Set(dto.items.map((item) => item.productId)),
    ].map((id) => parseObjectId(id, 'productId'));
    const products = await this.productModel
      .find({ _id: { $in: productIds }, isAvailable: true })
      .exec();
    const productsById = new Map(products.map((product) => [product.id, product]));

    const lines: Array<{
      productId: string;
      combinationId: string | null;
      productName: string;
      sku: string;
      variantName: string;
      quantity: number;
      unitPrice: number;
    }> = [];

    for (const item of dto.items) {
      const combinationId = await this.assertCartLine({
        productId: item.productId,
        combinationId: item.combinationId ?? undefined,
        quantity: item.quantity,
      });

      const product = productsById.get(item.productId);
      if (!product) {
        throw new BadRequestException('Product not found or unavailable');
      }

      const cartLine: CartItem = {
        productId: parseObjectId(item.productId, 'productId'),
        combinationId: combinationId
          ? parseObjectId(combinationId, 'combinationId')
          : null,
        quantity: item.quantity,
      };
      const resolved = this.resolveLine(product, cartLine);
      if (!resolved) {
        throw new BadRequestException('Invalid cart line');
      }

      lines.push({
        productId: product.id,
        combinationId,
        productName: product.name,
        sku: resolved.sku,
        variantName: resolved.variantName,
        quantity: item.quantity,
        unitPrice: resolved.unitPrice,
      });
    }

    const customerName = [dto.firstName, dto.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();

    return this.ordersService.createFromStorefront({
      customerName,
      phone: dto.phone,
      address: formatGuestAddress(dto),
      latitude: dto.latitude,
      longitude: dto.longitude,
      lines,
    });
  }

  trackOrder(orderId: string, phone: string) {
    return this.ordersService.trackGuestOrder(orderId, phone);
  }

  private async assertCartLine(dto: AddCartItemDto): Promise<string | null> {
    const product = await this.productModel
      .findOne({
        _id: parseObjectId(dto.productId, 'productId'),
        isAvailable: true,
      })
      .exec();
    if (!product) {
      throw new BadRequestException('Product not found or unavailable');
    }

    const hasVariants = product.variants.length > 0;
    if (!hasVariants) {
      if (dto.combinationId) {
        throw new BadRequestException('Product has no variants');
      }
      if ((product.baseStock?.yow ?? 0) <= 0) {
        throw new BadRequestException('This item is currently out of stock');
      }
      return null;
    }

    let combinationId = dto.combinationId?.trim() || null;
    if (!combinationId) {
      const available = product.combinations.filter((entry) => entry.isAvailable);
      const fallback = available.find((entry) => entry._id);
      if (!fallback?._id) {
        throw new BadRequestException(
          'combinationId is required for this product',
        );
      }
      combinationId = String(fallback._id);
    }

    const combination = product.combinations.find(
      (entry) => String(entry._id) === combinationId,
    );
    if (!combination || !combination.isAvailable) {
      throw new BadRequestException('Combination not found or unavailable');
    }
    if ((combination.stock?.yow ?? 0) <= 0) {
      throw new BadRequestException('This item is currently out of stock');
    }
    return combinationId;
  }

  private assertCouponUsable(
    coupon: CouponDocument | null,
  ): asserts coupon is CouponDocument {
    const now = new Date();
    if (
      !coupon ||
      !coupon.isActive ||
      coupon.startDate > now ||
      coupon.endDate < now
    ) {
      throw new BadRequestException('Invalid or expired coupon');
    }
    if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Invalid or expired coupon');
    }
  }

  private calculateDiscount(subtotal: number, coupon: CouponDocument): number {
    const raw =
      coupon.discountType === DiscountType.Percentage
        ? (subtotal * coupon.discountValue) / 100
        : coupon.discountValue;
    return roundMoney(Math.min(Math.max(raw, 0), subtotal));
  }

  private async buildCartResponse(customer: CustomerDocument) {
    const priced = await this.priceCart(customer);
    if (customer.appliedCoupon) {
      const coupon = await this.couponModel
        .findOne({ code: customer.appliedCoupon })
        .exec();
      try {
        this.assertCouponUsable(coupon);
        customer.discountAmount = this.calculateDiscount(
          priced.subtotal,
          coupon,
        );
      } catch {
        customer.appliedCoupon = null;
        customer.discountAmount = 0;
      }
    } else if (customer.discountAmount) {
      customer.discountAmount = 0;
    }
    if (
      customer.isModified('appliedCoupon') ||
      customer.isModified('discountAmount')
    ) {
      await customer.save();
    }
    return this.toCartResponse(priced, customer);
  }

  private toCartResponse(
    priced: Awaited<ReturnType<StorefrontCartService['priceCart']>>,
    customer: CustomerDocument,
  ) {
    const discountAmount = roundMoney(
      Math.min(customer.discountAmount ?? 0, priced.subtotal),
    );
    return {
      items: priced.items,
      subtotal: priced.subtotal,
      appliedCoupon: customer.appliedCoupon,
      discountAmount,
      total: roundMoney(priced.subtotal - discountAmount),
    };
  }

  private async priceCart(customer: CustomerDocument) {
    const productIds = [
      ...new Set(customer.cart.map((item) => String(item.productId))),
    ].map((id) => parseObjectId(id, 'productId'));
    const products = await this.productModel.find({ _id: { $in: productIds } }).exec();
    const productsById = new Map(products.map((product) => [product.id, product]));

    const items: Array<{
      id: string;
      productId: string;
      combinationId: string | null;
      productName: string;
      sku: string;
      variantName: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
      thumbnail: string;
    }> = [];

    for (const line of customer.cart) {
      const product = productsById.get(String(line.productId));
      if (!product || !product.isAvailable) {
        continue;
      }

      const resolved = this.resolveLine(product, line);
      if (!resolved) {
        continue;
      }

      const lineTotal = roundMoney(resolved.unitPrice * line.quantity);
      items.push({
        id: String(line._id),
        productId: product.id,
        combinationId: line.combinationId ? String(line.combinationId) : null,
        productName: product.name,
        sku: resolved.sku,
        variantName: resolved.variantName,
        quantity: line.quantity,
        unitPrice: resolved.unitPrice,
        lineTotal,
        thumbnail:
          product.media.find((entry) => entry.isThumbnail)?.url ??
          product.media[0]?.url ??
          '',
      });
    }

    const subtotal = roundMoney(
      items.reduce((sum, item) => sum + item.lineTotal, 0),
    );

    return { items, subtotal };
  }

  private resolveLine(
    product: ProductDocument,
    line: CartItem,
  ): { sku: string; variantName: string; unitPrice: number } | null {
    const hasVariants = product.variants.length > 0;
    if (!hasVariants) {
      return {
        sku: product.sku ?? '',
        variantName: '',
        unitPrice: resolvePromotionPrice(product.price, product).finalPrice,
      };
    }

    if (!line.combinationId) {
      return null;
    }

    const combination = product.combinations.find(
      (entry) => String(entry._id) === String(line.combinationId),
    );
    if (!combination || !combination.isAvailable) {
      return null;
    }

    const mapping = mapToRecord(combination.skuMapping);
    const variantName = product.variants
      .map((group) => mapping[group.name])
      .filter((label): label is string => Boolean(label))
      .join(' / ');

    return {
      sku: combination.sku ?? '',
      variantName,
      unitPrice: resolvePromotionPrice(combination.price, product).finalPrice,
    };
  }
}

function formatAddress(address: {
  phoneNumber: string;
  city: string;
  area?: string;
  district?: string;
  mainAddress: string;
  additionalDetails?: string;
  buildingNumber?: string;
  floor?: string;
  apartment?: string;
  postalCode?: string;
}): string {
  const parts = [
    `Phone: ${address.phoneNumber}`,
    `City: ${address.city}`,
    `Address: ${address.mainAddress}`,
  ];
  if (address.area) {
    parts.push(`Area: ${address.area}`);
  }
  if (address.district) {
    parts.push(`District: ${address.district}`);
  }
  if (address.buildingNumber) {
    parts.push(`Building: ${address.buildingNumber}`);
  }
  if (address.floor) {
    parts.push(`Floor: ${address.floor}`);
  }
  if (address.apartment) {
    parts.push(`Apartment: ${address.apartment}`);
  }
  if (address.postalCode) {
    parts.push(`Postal Code: ${address.postalCode}`);
  }
  if (address.additionalDetails) {
    parts.push(`Additional: ${address.additionalDetails}`);
  }
  return parts.join(', ');
}

function formatGuestAddress(address: GuestCheckoutAddressFields): string {
  const parts = [`City: ${address.city}`, `Street: ${address.street}`];
  if (address.area) {
    parts.push(`Area: ${address.area}`);
  }
  if (address.district) {
    parts.push(`District: ${address.district}`);
  }
  if (address.building) {
    parts.push(`Building: ${address.building}`);
  }
  if (address.floor) {
    parts.push(`Floor: ${address.floor}`);
  }
  if (address.apartment) {
    parts.push(`Apartment: ${address.apartment}`);
  }
  if (address.postalCode) {
    parts.push(`Postal Code: ${address.postalCode}`);
  }
  if (address.additionalDetails) {
    parts.push(`Additional: ${address.additionalDetails}`);
  }
  return parts.join(', ');
}