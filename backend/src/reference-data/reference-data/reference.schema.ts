import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class Airport {
  @Prop({ required: true, uppercase: true, unique: true, index: true }) code: string;
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ required: true, trim: true, index: true }) city: string;
  @Prop({ required: true, trim: true, index: true }) country: string;
  @Prop({ required: true, trim: true, index: true }) cityId: string;
  @Prop({ required: true, trim: true, index: true }) countryCode: string;
  @Prop({ required: true }) timeZone: string;
  @Prop() latitude?: number;
  @Prop() longitude?: number;
}

export const AirportSchema = SchemaFactory.createForClass(Airport);

@Schema({ timestamps: true })
export class ReferenceValue {
  @Prop({ required: true, enum: ['country', 'city', 'currency', 'attraction'], index: true }) category: string;
  // Keep dataset IDs exactly as supplied (city slugs can be lowercase).
  @Prop({ required: true, index: true }) code: string;
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ trim: true }) country?: string;
  @Prop({ trim: true }) cityId?: string;
  /** Currency code for country records (from Countries.csv). */
  @Prop({ trim: true }) currency?: string;
}

export const ReferenceValueSchema = SchemaFactory.createForClass(ReferenceValue);
ReferenceValueSchema.index({ category: 1, code: 1 }, { unique: true });
