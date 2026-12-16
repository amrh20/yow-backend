import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CustomerDocument = HydratedDocument<Customer> & {
  createdAt: Date;
  updatedAt: Date;
};

@Schema({ _id: true })
export class CustomerAddress {
  _id?: Types.ObjectId;

  @Prop({ required: true, trim: true })
  phoneNumber: string;

  @Prop({ required: true, trim: true })
  city: string;

  @Prop({ type: String, default: '', trim: true })
  area: string;

  @Prop({ type: String, default: '', trim: true })
  district: string;

  @Prop({ required: true, trim: true })
  mainAddress: string;

  @Prop({ type: String, default: '', trim: true })
  additionalDetails: string;

  @Prop({ type: String, default: '', trim: true })
  buildingNumber: string;

  @Prop({ type: String, default: '', trim: true })
  floor: string;

  @Prop({ type: String, default: '', trim: true })
  apartment: string;

  @Prop({ type: String, default: '', trim: true })
  postalCode: string;

  @Prop({ type: Number, required: false })
  latitude?: number;

  @Prop({ type: Number, required: false })
  longitude?: number;

  @Prop({ required: true, default: false })
  isDefault: boolean;
}

export const CustomerAddressSchema =
  SchemaFactory.createForClass(CustomerAddress);

@Schema({ _id: true })
export class CartItem {
  _id?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, default: null })
  combinationId: Types.ObjectId | null;

  @Prop({ required: true, min: 1 })
  quantity: number;
}

export const CartItemSchema = SchemaFactory.createForClass(CartItem);

@Schema({ timestamps: true, collection: 'customers' })
export class Customer {
  @Prop({ required: true, trim: true })
  fullName: string;

  @Prop({ required: true, unique: true, trim: true })
  mobileNumber: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ type: String, default: null, select: false })
  refreshTokenHash: string | null;

  @Prop({ type: [CustomerAddressSchema], default: [] })
  addresses: CustomerAddress[];

  @Prop({ type: [CartItemSchema], default: [] })
  cart: CartItem[];

  @Prop({ type: [{ type: Types.ObjectId, ref: 'Product' }], default: [] })
  wishlist: Types.ObjectId[];

  @Prop({ type: String, default: null, uppercase: true, trim: true })
  appliedCoupon: string | null;

  @Prop({ required: true, default: 0, min: 0 })
  discountAmount: number;

  @Prop({ required: true, default: false })
  isBlocked: boolean;
}

export const CustomerSchema = SchemaFactory.createForClass(Customer);