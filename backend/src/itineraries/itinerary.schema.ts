import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema()
export class ItineraryActivity {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ default: '' }) description: string;
  @Prop({ type: String }) time?: string;
  @Prop({ min: 0 }) cost?: number;
  @Prop({ trim: true, uppercase: true, default: () => (process.env.PLATFORM_CURRENCY ?? 'EGP').toUpperCase() }) currency?: string;
  @Prop({ type: [String], default: [] }) images: string[];
}

@Schema()
export class ItineraryBudgetEntry {
  @Prop({ required: true }) category: string;
  @Prop({ required: true, min: 0 }) amount: number;
  @Prop({ required: true }) currency: string;
}

@Schema()
export class ItineraryTransportEntry {
  @Prop({ required: true }) mode: string;
  @Prop({ required: true }) fromCity: string;
  @Prop({ required: true }) toCity: string;
  @Prop({ required: true, min: 0 }) amount: number;
  @Prop({ required: true }) currency: string;
}

@Schema()
export class ItineraryDay {
  @Prop({ required: true, min: 1 }) number: number;
  @Prop({ required: true, trim: true }) city: string;
  @Prop({ default: '' }) notes: string;
  @Prop({ type: [ItineraryActivity], default: [] }) activities: ItineraryActivity[];
  @Prop({ type: [ItineraryBudgetEntry], default: [] }) budget: ItineraryBudgetEntry[];
  @Prop({ type: [ItineraryTransportEntry], default: [] }) transport: ItineraryTransportEntry[];
}

@Schema({ _id: false })
export class ItineraryBookingLink {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true }) bookingId: Types.ObjectId;
  @Prop({ type: String, enum: ['flight', 'hotel'], required: true }) type: string;
  @Prop({ required: true }) reference: string;
  @Prop({ default: '' }) summary: string;
  @Prop({ default: Date.now }) attachedAt: Date;
}

@Schema({ timestamps: true })
export class Itinerary {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) ownerId: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 100 }) title: string;
  @Prop({ type: [String], required: true }) countries: string[];
  @Prop({ required: true, type: Date }) startDate: Date;
  @Prop({ type: String, enum: ['Private', 'Public'], default: 'Private', index: true }) visibility: string;
  @Prop({ type: [ItineraryDay], default: [] }) days: ItineraryDay[];
  @Prop({ type: [ItineraryBookingLink], default: [] }) linkedBookings: ItineraryBookingLink[];
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) clonedFromAuthor?: Types.ObjectId;
  @Prop({ default: false, index: true }) hidden: boolean;
}

export const ItinerarySchema = SchemaFactory.createForClass(Itinerary);
