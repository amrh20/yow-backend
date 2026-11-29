export const CHANNEL_STOCK_KEYS = ['yow', 'amazon', 'noon', 'jumia'] as const;

export type ChannelStockKey = (typeof CHANNEL_STOCK_KEYS)[number];

export interface ChannelStockValues {
  yow: number;
  amazon: number;
  noon: number;
  jumia: number;
}

export const EMPTY_CHANNEL_STOCK: ChannelStockValues = {
  yow: 0,
  amazon: 0,
  noon: 0,
  jumia: 0,
};

export const LOW_STOCK_THRESHOLD = 10;

export function toChannelStock(stock: ChannelStockValues): ChannelStockValues {
  return {
    yow: stock.yow,
    amazon: stock.amazon,
    noon: stock.noon,
    jumia: stock.jumia,
  };
}

export function sumChannelStock(stock: ChannelStockValues): number {
  return CHANNEL_STOCK_KEYS.reduce((sum, key) => sum + stock[key], 0);
}

export function addChannelStock(
  left: ChannelStockValues,
  right: ChannelStockValues,
): ChannelStockValues {
  return {
    yow: left.yow + right.yow,
    amazon: left.amazon + right.amazon,
    noon: left.noon + right.noon,
    jumia: left.jumia + right.jumia,
  };
}
