import * as bcrypt from 'bcrypt';
import { Role } from '../common/enums/role.enum';
import { AdminBootstrapService } from './admin-bootstrap.service';

describe('AdminBootstrapService', () => {
  it('creates a hashed first administrator that must change its password', async () => {
    const config = {
      get: jest.fn((key: string) => ({
        INITIAL_ADMIN_EMAIL: 'admin@example.test',
        INITIAL_ADMIN_PASSWORD: 'ValidAdminPassword123',
      })[key]),
    };
    const users = {
      findOne: jest.fn().mockResolvedValue(null),
      exists: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async (account) => account),
    };
    const service = new AdminBootstrapService(config as never, users as never);

    await service.onModuleInit();

    const account = users.create.mock.calls[0][0];
    expect(account).toMatchObject({
      email: 'admin@example.test',
      role: Role.ADMIN,
      mustChangePassword: true,
    });
    expect(account.passwordHash).not.toBe('ValidAdminPassword123');
    await expect(bcrypt.compare('ValidAdminPassword123', account.passwordHash)).resolves.toBe(true);
  });

  it('does not overwrite an existing administrator', async () => {
    const config = {
      get: jest.fn((key: string) => ({
        INITIAL_ADMIN_EMAIL: 'admin@example.test',
        INITIAL_ADMIN_PASSWORD: 'ValidAdminPassword123',
      })[key]),
    };
    const users = {
      findOne: jest.fn().mockResolvedValue({ role: Role.ADMIN }),
      exists: jest.fn(),
      create: jest.fn(),
    };
    const service = new AdminBootstrapService(config as never, users as never);

    await service.onModuleInit();

    expect(users.exists).not.toHaveBeenCalled();
    expect(users.create).not.toHaveBeenCalled();
  });
});
