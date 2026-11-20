import { Body, ConflictException, Controller, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { IsEmail, IsIn, IsMongoId, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import * as bcrypt from 'bcrypt';
import { Model, Types } from 'mongoose';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { User } from '../users/schemas/user.schema';
import { Airline } from '../airlines/airline.schema';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuditLog } from './audit-log.schema';
import { Notification } from '../notifications/notification.schema';

class CreateModeratorDto {
  @ApiProperty({ example: 'Daniel Rivera' })
  @IsString() @MinLength(1) name: string;
  @ApiProperty({ example: 'daniel.rivera@example.com' })
  @IsEmail() email: string;
  @ApiProperty({ example: Role.AIRLINE_MODERATOR, enum: [Role.AIRLINE_MODERATOR, Role.HOTEL_MODERATOR] })
  @IsIn([Role.AIRLINE_MODERATOR, Role.HOTEL_MODERATOR]) role: Role;
  @ApiProperty({ example: '6afd0df4d5d9a0c0b5d3773a' })
  @IsMongoId() providerId: string;
  @ApiProperty({ example: 'SkyMod2026!' })
  @IsString() @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/) temporaryPassword: string;
}

class ResetPasswordDto {
  @ApiProperty({ example: 'SkyMod2026!' })
  @IsString() @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/) temporaryPassword: string;
}

@Controller('admin/accounts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
  ) {}

  @Post('moderators')
  async createModerator(@Body() input: CreateModeratorDto, @CurrentUser() admin: { userId: string }) {
    const email = input.email.trim().toLowerCase();
    if (await this.users.exists({ email })) throw new ConflictException('Email is already registered');
    const provider = input.role === Role.AIRLINE_MODERATOR
      ? await this.airlines.findById(input.providerId)
      : await this.hotels.findById(input.providerId);
    if (!provider) throw new NotFoundException('Provider not found');
    const existingModerator = input.role === Role.AIRLINE_MODERATOR
      ? (provider as Airline).ownerId
      : (provider as Hotel).moderatorId;
    if (existingModerator) throw new ConflictException('This provider already has a moderator');

    const moderator = await this.users.create({
      name: input.name.trim(), email, role: input.role,
      passwordHash: await bcrypt.hash(input.temporaryPassword, 12),
      assignedProviderId: new Types.ObjectId(input.providerId), mustChangePassword: true,
    });
    // Keep the provider's moderator reference and the account's assigned provider in sync.
    if (input.role === Role.AIRLINE_MODERATOR) {
      await this.airlines.updateOne({ _id: input.providerId }, { $set: { ownerId: moderator._id } });
    } else {
      await this.hotels.updateOne({ _id: input.providerId }, { $set: { moderatorId: moderator._id } });
    }
    await this.auditLogs.create({ adminId: admin.userId, action: 'create_moderator', entityType: 'user', entityId: moderator._id,
      details: { role: input.role, providerId: input.providerId } });
    return { id: moderator.id, name: moderator.name, email: moderator.email, role: moderator.role, assignedProviderId: moderator.assignedProviderId };
  }

  @Post(':id/reset-password')
  async resetPassword(@Param('id') id: string, @Body() input: ResetPasswordDto, @CurrentUser() admin: { userId: string }) {
    const user = await this.users.findById(id);
    if (!user || ![Role.USER, Role.HOTEL_MODERATOR, Role.AIRLINE_MODERATOR].includes(user.role)) {
      throw new NotFoundException('Account not found');
    }
    user.passwordHash = await bcrypt.hash(input.temporaryPassword, 12);
    user.mustChangePassword = true;
    user.refreshTokenHash = undefined;
    await user.save();
    await this.auditLogs.create({ adminId: admin.userId, action: 'reset_password', entityType: 'user', entityId: user._id });
    return { message: 'Temporary password set. The user must change it at next login.' };
  }

  @Get()
  async list(
    @Query('page') page = '1',
    @Query('search') search = '',
    @Query('role') role?: Role,
    @Query('status') status?: string,
  ) {
    const pageNumber = Math.max(1, Number(page) || 1);
    const filters: Record<string, unknown> = {};
    if (role) filters.role = role;
    if (status) filters.status = status;
    if (search.trim()) filters.$or = [
      { name: { $regex: this.escapeRegex(search.trim()), $options: 'i' } },
      { email: { $regex: this.escapeRegex(search.trim()), $options: 'i' } },
    ];

    const [accounts, total] = await Promise.all([
      this.users.find(filters).select('name email role status createdAt').sort({ createdAt: -1 })
        .skip((pageNumber - 1) * 10).limit(10).lean(),
      this.users.countDocuments(filters),
    ]);
    return { items: accounts, page: pageNumber, pageSize: 10, total };
  }

  @Patch(':id/suspend')
  async suspend(@Param('id') id: string, @CurrentUser() admin: { userId: string }) { return this.setStatus(id, 'suspended', admin.userId); }

  @Patch(':id/reactivate')
  async reactivate(@Param('id') id: string, @CurrentUser() admin: { userId: string }) { return this.setStatus(id, 'active', admin.userId); }

  private async setStatus(id: string, status: string, adminId: string) {
    const user = await this.users.findByIdAndUpdate(id, { status }, { returnDocument: 'after' })
      .select('name email role status');
    if (!user) throw new NotFoundException('Account not found');
    await this.auditLogs.create({ adminId, action: status === 'active' ? 'reactivate_account' : 'suspend_account', entityType: 'user', entityId: user._id });
    await this.notifications.create({
      userId: user._id,
      type: 'account_status',
      message: status === 'active' ? 'Your account has been reactivated.' : 'Your account has been suspended.',
      data: { status },
    });
    return user;
  }

  private escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
}
