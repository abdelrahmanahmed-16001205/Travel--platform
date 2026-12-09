import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  async byEmail(email: string, includePassword = false): Promise<UserDocument | null> {
    const query = this.users.findOne({ email: email.trim().toLowerCase() });
    if (includePassword) query.select('+passwordHash +refreshTokenHash');
    return query.exec() as Promise<UserDocument | null>;
  }

  async byId(id: string, includePassword = false): Promise<UserDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Account not found');
    const query = this.users.findById(id);
    if (includePassword) query.select('+passwordHash +refreshTokenHash');
    const user = await query.exec();
    if (!user) throw new NotFoundException('Account not found');
    return user as UserDocument;
  }

  create(values: Partial<User>): Promise<UserDocument> {
    return this.users.create(values);
  }

  /**
   * ACC-06: record activity for an authenticated request, throttled to once a
   * minute so ordinary browsing does not write to the database on every call.
   */
  async touch(id: string) {
    if (!Types.ObjectId.isValid(id)) return;
    const cutoff = new Date(Date.now() - 60_000);
    await this.users.updateOne(
      { _id: id, $or: [{ lastActivityAt: { $exists: false } }, { lastActivityAt: { $lt: cutoff } }] },
      { $set: { lastActivityAt: new Date() } },
    ).catch(() => undefined);
  }

  async update(id: string, changes: { name?: string; phone?: string; preferredCurrency?: string }) {
    const user = await this.byId(id);
    for (const field of ['name', 'phone', 'preferredCurrency'] as const) {
      if (changes[field] !== undefined) (user as unknown as Record<string, unknown>)[field] = changes[field];
    }
    await user.save();
    return this.safeView(user);
  }

  safeView(user: UserDocument) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      phone: user.phone,
      preferredCurrency: user.preferredCurrency,
      mustChangePassword: user.mustChangePassword,
      emailVerified: user.emailVerified !== false,
      assignedProviderId: user.assignedProviderId?.toString(),
      createdAt: (user as UserDocument & { createdAt?: Date }).createdAt,
    };
  }
}
