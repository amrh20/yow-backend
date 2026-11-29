import { ProductDiscountType } from '../enums/product-discount-type.enum';
import { roundMoney } from './money';

export type PromotionFields = {
  isOnSale?: boolean;
  saleDiscountType?: ProductDiscountType | string;
  saleDiscountValue?: number | null;
  saleStartDate?: Date | null;
  saleEndDate?: Date | null;
  isHotDeal?: boolean;
  hotDealDiscountType?: ProductDiscountType | string;
  hotDealDiscountValue?: number | null;
  hotDealStartDate?: Date | null;
  hotDealEndDate?: Date | null;
};

export type ResolvedPromotionPrice = {
  finalPrice: number;
  isHotDealActive: boolean;
  isSaleActive: boolean;
  discountPercentage?: number;
  hotDealEndDate?: Date;
};

export function computeFinalPrice(
  price: number,
  discountType: ProductDiscountType | string,
  discountValue: number | null | undefined,
): number {
  const value = discountValue ?? 0;
  if (discountType === ProductDiscountType.None || value <= 0) {
    return roundMoney(price);
  }
  if (discountType === ProductDiscountType.Fixed) {
    return roundMoney(Math.max(0, price - value));
  }
  return roundMoney(Math.max(0, price - (price * value) / 100));
}

export function normalizeDiscountValue(
  discountType: ProductDiscountType | string,
  discountValue: number | null | undefined,
): number {
  if (discountType === ProductDiscountType.None || discountValue == null) {
    return 0;
  }
  return discountValue;
}

export function isWithinPromotionWindow(
  startDate: Date | null | undefined,
  endDate: Date | null | undefined,
  now: number = Date.now(),
): boolean {
  const start = startDate?.getTime();
  const end = endDate?.getTime();
  return start != null && end != null && start <= now && end >= now;
}

export function resolvePromotionPrice(
  basePrice: number,
  product: PromotionFields,
  now: number = Date.now(),
): ResolvedPromotionPrice {
  if (
    product.isHotDeal === true &&
    isWithinPromotionWindow(
      product.hotDealStartDate,
      product.hotDealEndDate,
      now,
    )
  ) {
    const finalPrice = computeFinalPrice(
      basePrice,
      product.hotDealDiscountType ?? ProductDiscountType.None,
      product.hotDealDiscountValue,
    );
    return {
      finalPrice,
      isHotDealActive: true,
      isSaleActive: false,
      ...promotionExtras(basePrice, finalPrice, product.hotDealEndDate ?? undefined),
    };
  }

  if (
    product.isOnSale === true &&
    isWithinPromotionWindow(product.saleStartDate, product.saleEndDate, now)
  ) {
    const finalPrice = computeFinalPrice(
      basePrice,
      product.saleDiscountType ?? ProductDiscountType.None,
      product.saleDiscountValue,
    );
    return {
      finalPrice,
      isHotDealActive: false,
      isSaleActive: true,
      ...promotionExtras(basePrice, finalPrice),
    };
  }

  const finalPrice = roundMoney(basePrice);
  return {
    finalPrice,
    isHotDealActive: false,
    isSaleActive: false,
    ...promotionExtras(basePrice, finalPrice),
  };
}

function promotionExtras(
  basePrice: number,
  finalPrice: number,
  hotDealEndDate?: Date,
): Pick<ResolvedPromotionPrice, 'discountPercentage' | 'hotDealEndDate'> {
  const extras: Pick<
    ResolvedPromotionPrice,
    'discountPercentage' | 'hotDealEndDate'
  > = {};
  if (hotDealEndDate) {
    extras.hotDealEndDate = hotDealEndDate;
  }
  if (basePrice > 0 && finalPrice < basePrice) {
    extras.discountPercentage = Math.round(
      ((basePrice - finalPrice) / basePrice) * 100,
    );
  }
  return extras;
}
