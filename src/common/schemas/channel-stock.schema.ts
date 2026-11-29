import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ChannelStock {
  @Prop({ required: true, min: 0, default: 0 })
  yow: number;

  @Prop({ required: true, min: 0, default: 0 })
  amazon: number;

  @Prop({ required: true, min: 0, default: 0 })
  noon: number;

  @Prop({ required: true, min: 0, default: 0 })
  jumia: number;
}

export const ChannelStockSchema = SchemaFactory.createForClass(ChannelStock);
