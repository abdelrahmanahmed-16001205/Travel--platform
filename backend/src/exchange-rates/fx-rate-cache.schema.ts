import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * Database-backed cache for the daily exchange-rate snapshot (ITN-18).
 * One document per base currency; the backend treats it as the fallback
 * whenever the public provider is unavailable.
 */
@Schema({ timestamps: true })
export class FxRateCache {
  @Prop({ required: true, uppercase: true, unique: true, index: true })
  base: string;

  @Prop({ type: Object, required: true })
  rates: Record<string, number>;

  @Prop({ required: true })
  date: string;

  @Prop({ required: true })
  timestamp: number;

  @Prop({ type: Date, required: true })
  fetchedAt: Date;
}

export const FxRateCacheSchema = SchemaFactory.createForClass(FxRateCache);
