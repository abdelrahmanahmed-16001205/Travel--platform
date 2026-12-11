import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { Model } from 'mongoose';
import { User, UserDocument } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto, RegisterDto, UpdateProfileDto } from './dto/auth.dto';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { Flight } from '../flights/flight.schema';
import { Post } from '../posts/post.schema';
import { Itinerary } from '../itineraries/itinerary.schema';
import { MailService } from '../mail/mail.service';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
/** ACC-06: an authenticated session with no request for this long must log in again. */
const IDLE_SESSION_TIMEOUT = 30 * 60 * 1000;
const VERIFICATION_TTL = 24 * 60 * 60 * 1000;
const RESET_TTL = 30 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Post.name) private readonly posts: Model<Post>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
  ) {}

  async register(input: RegisterDto) {
    if (!input.termsAccepted) throw new ForbiddenException('Please accept the terms and privacy policy');
    if (await this.usersService.byEmail(input.email)) throw new ConflictException('Email is already registered');
    const user = await this.usersService.create({
      name: input.name.trim(), email: input.email.trim().toLowerCase(),
      passwordHash: await bcrypt.hash(input.password, 12), termsAccepted: true,
      emailVerified: false,
    });
    const token = await this.issueVerification(user);
    return { ...this.usersService.safeView(user), verificationSent: true, ...this.devToken(token) };
  }

  async requestEmailVerification(userId: string) {
    const user = await this.usersService.byId(userId);
    if (user.emailVerified !== false) throw new BadRequestException('This email address is already verified');
    const token = await this.issueVerification(user);
    return { message: 'A verification link has been sent to your email address', ...this.devToken(token) };
  }

  async resendVerificationByEmail(email: string) {
    const generic = { message: 'If that account exists and is unverified, a verification link has been sent.' };
    if (!email?.trim()) throw new BadRequestException('Enter your email address');
    const user = await this.users.findOne({ email: email.trim().toLowerCase(), status: 'active' });
    if (!user || user.emailVerified !== false) return generic;
    const token = await this.issueVerification(user);
    return { ...generic, ...this.devToken(token) };
  }

  async confirmEmail(token: string) {
    if (!token?.trim()) throw new BadRequestException('Enter the verification token from your email');
    const user = await this.users.findOne({
      emailVerificationTokenHash: this.hashToken(token.trim()),
      emailVerificationExpiresAt: { $gt: new Date() },
    }).select('+emailVerificationTokenHash');
    if (!user) throw new BadRequestException('This verification link is invalid or has expired');
    user.emailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    await user.save();
    return { message: 'Email address verified', user: this.usersService.safeView(user) };
  }

  async forgotPassword(email: string) {
    const generic = { message: 'If that email is registered, a password reset link has been sent' };
    const user = await this.users.findOne({ email: email.trim().toLowerCase(), status: 'active' });
    if (!user) return generic;
    const token = this.newToken();
    user.passwordResetTokenHash = this.hashToken(token);
    user.passwordResetExpiresAt = new Date(Date.now() + RESET_TTL);
    await user.save();
    await this.mail.send({
      to: user.email,
      subject: 'Reset your Travel Platform password',
      body: [
        `Hello ${user.name},`,
        '',
        'Use the token below to choose a new password. It expires in 30 minutes.',
        '',
        token,
        '',
        'If you did not request this, you can ignore this message.',
      ].join('\n'),
      purpose: 'password-reset',
    });
    return { ...generic, ...this.devToken(token) };
  }

  async resetPassword(token: string, newPassword: string) {
    if (!token?.trim()) throw new BadRequestException('Enter the reset token from your email');
    const user = await this.users.findOne({
      passwordResetTokenHash: this.hashToken(token.trim()),
      passwordResetExpiresAt: { $gt: new Date() },
    }).select('+passwordHash +passwordResetTokenHash');
    if (!user) throw new BadRequestException('This reset link is invalid or has expired');
    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.refreshTokenHash = undefined;
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();
    return { message: 'Password updated. Please log in with your new password.' };
  }

  async login(email: string, password: string) {
    const user = await this.usersService.byEmail(email, true);
    if (!user) throw new UnauthorizedException('Invalid email or password');
    if (user.status === 'suspended') throw new ForbiddenException('Account suspended');
    if (user.status !== 'active') throw new UnauthorizedException('Invalid email or password');
    if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true' && user.emailVerified === false) {
      throw new ForbiddenException('Verify your email address before signing in');
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      throw new ForbiddenException('Account locked. Try again in 15 minutes.');
    }
    if (user.lockUntil) {
      user.failedLoginAttempts = 0;
      user.lockUntil = undefined;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= MAX_LOGIN_FAILURES) user.lockUntil = new Date(Date.now() + FIFTEEN_MINUTES);
      await user.save();
      if (user.lockUntil) throw new ForbiddenException('Account locked for 15 minutes');
      throw new UnauthorizedException('Invalid email or password');
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();
    return this.issueTokens(user.id, user.role, user.mustChangePassword);
  }

  async refresh(token: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; role: string }>(token, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      const user = await this.usersService.byId(payload.sub, true);
      if (!user.refreshTokenHash || !(await bcrypt.compare(token, user.refreshTokenHash))) {
        throw new UnauthorizedException('Session expired');
      }
      if (user.status !== 'active') throw new UnauthorizedException('Account is not active');
      if (user.lastActivityAt && Date.now() - user.lastActivityAt.getTime() > IDLE_SESSION_TIMEOUT) {
        user.refreshTokenHash = undefined;
        user.lastActivityAt = undefined;
        await user.save();
        throw new UnauthorizedException('Session expired after 30 minutes of inactivity');
      }
      return this.issueTokens(user.id, user.role, user.mustChangePassword);
    } catch {
      throw new UnauthorizedException('Session expired');
    }
  }

  async logout(userId: string) {
    await this.users.updateOne({ _id: userId }, { $unset: { refreshTokenHash: 1 } });
    return { message: 'You have been logged out' };
  }

  async me(userId: string) {
    return this.usersService.safeView(await this.usersService.byId(userId));
  }

  async updateProfile(userId: string, changes: UpdateProfileDto) {
    const user = await this.usersService.byId(userId);
    if (changes.name !== undefined) user.name = changes.name.trim();
    if (changes.phone !== undefined) user.phone = changes.phone.trim();
    if (changes.preferredCurrency !== undefined) user.preferredCurrency = changes.preferredCurrency;
    await user.save();
    return this.usersService.safeView(user);
  }

  async changePassword(userId: string, input: ChangePasswordDto) {
    const user = await this.usersService.byId(userId, true);
    if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    user.passwordHash = await bcrypt.hash(input.newPassword, 12);
    user.mustChangePassword = false;
    user.refreshTokenHash = undefined;
    await user.save();
    return { message: 'Password updated. Please log in again.' };
  }

  async deactivateAccount(userId: string, confirmed: boolean) {
    if (!confirmed) throw new ForbiddenException('Confirm account deactivation to continue');
    const [flightBookings, hotelBooking] = await Promise.all([
      this.flightBookings.find({ userId, status: 'Confirmed' }).populate({
        path: 'flightId', match: { departureAt: { $gt: new Date() } }, select: '_id',
      }).select('_id flightId').lean(),
      this.hotelBookings.exists({ userId, status: 'Confirmed', checkIn: { $gt: new Date() } }),
    ]);
    if (flightBookings.some((booking) => booking.flightId) || hotelBooking) {
      throw new ForbiddenException('Your account cannot be deactivated while you have upcoming confirmed bookings');
    }

    const user = await this.usersService.byId(userId);
    user.status = 'deactivated';
    user.refreshTokenHash = undefined;
    await user.save();
    // Public content should stop appearing, while records and comment attribution remain intact.
    await Promise.all([
      this.posts.updateMany({ authorId: user._id }, { $set: { hidden: true } }),
      this.itineraries.updateMany({ ownerId: user._id }, { $set: { visibility: 'Private' } }),
    ]);
    return { message: 'Your account has been deactivated' };
  }

  private async issueVerification(user: UserDocument) {
    const token = this.newToken();
    user.emailVerificationTokenHash = this.hashToken(token);
    user.emailVerificationExpiresAt = new Date(Date.now() + VERIFICATION_TTL);
    await user.save();
    await this.mail.send({
      to: user.email,
      subject: 'Verify your Travel Platform email',
      body: [
        `Hello ${user.name},`,
        '',
        'Confirm your email address with the token below. It expires in 24 hours.',
        '',
        token,
        '',
        'If you did not create this account, ignore this message.',
      ].join('\n'),
      purpose: 'email-verification',
    });
    return token;
  }

  private newToken() { return randomBytes(32).toString('hex'); }
  private hashToken(token: string) { return createHash('sha256').update(token).digest('hex'); }

  /**
   * Local development has no mailbox, so the token is echoed back to the caller
   * outside production. In production the response never contains it.
   */
  private devToken(token: string) {
    return process.env.NODE_ENV === 'production' ? {} : { devToken: token };
  }

  private async issueTokens(userId: string, role: string, mustChangePassword = false) {
    const refreshToken = await this.jwt.signAsync(
      { sub: userId, role, mustChangePassword },
      { secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'), expiresIn: '7d' },
    );
    const user = await this.usersService.byId(userId, true);
    user.refreshTokenHash = await bcrypt.hash(refreshToken, 12);
    user.lastActivityAt = new Date();
    await user.save();
    const accessToken = await this.jwt.signAsync({ sub: userId, role, mustChangePassword }, { expiresIn: '30m' });
    return { accessToken, refreshToken, user: this.usersService.safeView(user) };
  }
}
