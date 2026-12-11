import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { Role } from '../../common/enums/role.enum';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  // The refresh token is created at login, so a new account has none yet.
  @Prop({ select: false })
  refreshTokenHash?: string;

  @Prop({ default: false })
  mustChangePassword: boolean;

  @Prop({ default: true })
  termsAccepted: boolean;

  // New registrations start unverified. Accounts created before the feature
  // existed have no value stored, so they are treated as verified.
  @Prop({ default: true })
  emailVerified: boolean;

  @Prop({ select: false })
  emailVerificationTokenHash?: string;

  @Prop({ type: Date })
  emailVerificationExpiresAt?: Date;

  @Prop({ select: false })
  passwordResetTokenHash?: string;

  @Prop({ type: Date })
  passwordResetExpiresAt?: Date;

  @Prop({ trim: true, default: '' })
  phone: string;

  @Prop({ type: String, enum: Object.values(Role), default: Role.USER })
  role: Role;

  @Prop({ type: String, enum: ['active', 'suspended', 'deactivated'], default: 'active' })
  status: 'active' | 'suspended' | 'deactivated';

  @Prop({ default: 0 })
  failedLoginAttempts: number;

  @Prop({ type: Date })
  lockUntil?: Date;

  // ACC-06: last authenticated request, used to expire an idle session after 30 minutes.
  @Prop({ type: Date })
  lastActivityAt?: Date;

  @Prop({ default: () => (process.env.PLATFORM_CURRENCY ?? 'EGP').toUpperCase() })
  preferredCurrency: string;

  // Only for hotel_moderator / airline_moderator: the one provider they manage
  @Prop({ type: MongooseSchema.Types.ObjectId })
  assignedProviderId?: Types.ObjectId;
}

export const UserSchema = SchemaFactory.createForClass(User);
