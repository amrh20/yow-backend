import { BadRequestException } from '@nestjs/common';
import { OrderChannel, OrderSource } from '../common/enums/order-channel.enum';
import { ChannelStockKey } from '../common/stock';

const ORDER_CHANNELS = new Set<string>(Object.values(OrderChannel));
const ORDER_SOURCES = new Set<string>(Object.values(OrderSource));

export const ORDER_CHANNEL_STOCK_KEY: Record<OrderChannel, ChannelStockKey> = {
  [OrderChannel.Yow]: 'yow',
  [OrderChannel.Amazon]: 'amazon',
  [OrderChannel.Noon]: 'noon',
  [OrderChannel.Jumia]: 'jumia',
};

export function toOrderChannel(value: string): OrderChannel {
  const code = value.trim().toUpperCase();
  if (!ORDER_CHANNELS.has(code)) {
    throw new BadRequestException('channel is invalid');
  }
  return code as OrderChannel;
}

export function toOrderSource(value: string): OrderSource {
  const code = value.trim().toUpperCase();
  if (!ORDER_SOURCES.has(code)) {
    throw new BadRequestException('source is invalid');
  }
  return code as OrderSource;
}
