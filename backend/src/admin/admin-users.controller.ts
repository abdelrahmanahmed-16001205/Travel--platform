import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import bcrypt from 'bcrypt';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { User } from '../users/schemas/user.schema';
import { AuditLog } from './audit-log.schema';

class ResetPasswordDto { temporaryPassword: string; }

@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminUsersController {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
  ) {}

  @Post(':id/reset-password')
  async resetPassword(@Param('id') id: string, @Body() input: ResetPasswordDto, @CurrentUser() admin: { userId: string }) {
    const user = await this.users.findById(id);
    if (!user || ![Role.USER, Role.HOTEL_MODERATOR, Role.AIRLINE_MODERATOR].includes(user.role)) {
      throw new (require('@nestjs/common').NotFoundException)('Account not found');
    }
    user.passwordHash = await bcrypt.hash(input.temporaryPassword, 12);
    user.mustChangePassword = true;
    user.refreshTokenHash = undefined;
    await user.save();
    await this.auditLogs.create({ adminId: new Types.ObjectId(admin.userId), action: 'reset_password', entityType: 'user', entityId: user._id });
    return { message: 'Temporary password set. The user must change it at next login.' };
  }
}