import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { Role } from '../common/enums/role.enum';
import { User } from '../users/schemas/user.schema';

@Injectable()
export class AdminBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  async onModuleInit() {
    const email = this.config.get<string>('INITIAL_ADMIN_EMAIL');
    const password = this.config.get<string>('INITIAL_ADMIN_PASSWORD');
    if (!email || !password) return;

    const existingAccount = await this.users.findOne({ email });
    if (existingAccount) {
      if (existingAccount.role !== Role.ADMIN) {
        throw new Error('INITIAL_ADMIN_EMAIL belongs to an account that is not an administrator');
      }
      return;
    }
    if (await this.users.exists({ role: Role.ADMIN })) {
      this.logger.warn('An administrator already exists; the configured bootstrap account was not created');
      return;
    }

    await this.users.create({
      name: 'Platform Administrator',
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: Role.ADMIN,
      status: 'active',
      termsAccepted: true,
      mustChangePassword: true,
    });
    this.logger.log(`Bootstrapped the initial administrator account ${email}`);
  }
}
