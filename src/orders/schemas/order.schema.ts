import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { FulfillmentType } from '../../common/enums/fulfillment-type.enum';
import {
  OrderChannel,
  OrderSource,
} from '../../common/enums/order-channel.enum';
import { OrderPaymentMethod } from '../../common/enums/order-payment-method.enum';
import { OrderStatus } from '../../common/enums/order-status.enum';

export type OrderDocument = HydratedDocument<Order> & {
  createdAt: Date;
  updatedAt: Date;
};

@Schema({ _id: false })
export class OrderCustomer {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  phone: string;

  @Prop({ default: '' })
  email: string;

  @Prop({ default: '' })
  address: string;

  @Prop({ type: Number, required: false })
  latitude?: number;

  @Prop({ type: Number, required: false })
  longitude?: number;
}

export const OrderCustomerSchema = SchemaFactory.createForClass(OrderCustomer);

@Schema({ _id: true })
export class OrderItem {
  _id?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, default: null })
  combinationId: Types.ObjectId | null;

  @Prop({ required: true, trim: true })
  productName: string;

  @Prop({ required: true, trim: true })
  sku: string;

  @Prop({ default: '' })
  variantName: string;

  @Prop({ required: true, min: 1 })
  quantity: number;

  @Prop({ required: true, min: 0 })
  unitPrice: number;

  @Prop({ required: true, min: 0 })
  costPrice: number;

  @Prop({ required: true, min: 0 })
  total: number;

  @Prop({ required: true, enum: FulfillmentType })
  fulfillmentType: FulfillmentType;
}

export const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

@Schema({ timestamps: true, collection: 'orders' })
export class Order {
  @Prop({ required: true, unique: true })
  orderNumber: string;

  @Prop({ required: true })
  date: Date;

  @Prop({ required: true, enum: OrderStatus, default: OrderStatus.Pending })
  status: OrderStatus;

  @Prop({ required: true, enum: OrderChannel })
  channel: OrderChannel;

  @Prop({
    type: String,
    enum: [...Object.values(OrderSource), null],
    default: null,
  })
  source: OrderSource | null;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: false })
  customerId?: Types.ObjectId;

  @Prop({ type: OrderCustomerSchema, required: true })
  customer: OrderCustomer;

  @Prop({ type: [OrderItemSchema], required: true })
  items: OrderItem[];

  @Prop({ required: true })
  hasOnDemandItems: boolean;

  @Prop({ required: true, min: 0 })
  subtotal: number;

  @Prop({ type: String, default: null, uppercase: true, trim: true })
  appliedCoupon: string | null;

  @Prop({ required: true, min: 0, default: 0 })
  discountAmount: number;

  @Prop({ required: true, min: 0, default: 0 })
  shippingFee: number;

  @Prop({ required: true, min: 0 })
  total: number;

  @Prop({
    required: true,
    enum: OrderPaymentMethod,
    default: OrderPaymentMethod.Cod,
  })
  paymentMethod: OrderPaymentMethod;
}

export const OrderSchema = SchemaFactory.createForClass(Order);

OrderSchema.index({ date: -1 });
OrderSchema.index({ channel: 1, source: 1, date: -1 });
