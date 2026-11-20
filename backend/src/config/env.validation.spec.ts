import { validateEnvironment } from './env.validation';

const validEnvironment = {
  MONGODB_URI: 'mongodb+srv://user:password@cluster.example.test/travel',
  JWT_SECRET: 'a'.repeat(48),
  JWT_REFRESH_SECRET: 'b'.repeat(48),
};

describe('validateEnvironment', () => {
  it('accepts a configured database and distinct strong JWT secrets', () => {
    expect(validateEnvironment(validEnvironment)).toMatchObject(validEnvironment);
  });

  it('rejects placeholder database configuration', () => {
    expect(() => validateEnvironment({
      ...validEnvironment,
      MONGODB_URI: 'mongodb+srv://<db-user>:<db-password>@<cluster-host>/travel',
    })).toThrow('MONGODB_URI must be a configured MongoDB connection string');
  });

  it('rejects missing or reused JWT secrets', () => {
    expect(() => validateEnvironment({ ...validEnvironment, JWT_SECRET: 'short' }))
      .toThrow('JWT_SECRET must be a non-placeholder secret of at least 32 characters');
    expect(() => validateEnvironment({ ...validEnvironment, JWT_REFRESH_SECRET: validEnvironment.JWT_SECRET }))
      .toThrow('JWT_SECRET and JWT_REFRESH_SECRET must be different');
  });

  it('requires both initial administrator credentials', () => {
    expect(() => validateEnvironment({ ...validEnvironment, INITIAL_ADMIN_EMAIL: 'admin@example.test' }))
      .toThrow('Set both INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD to bootstrap an administrator');
  });

  it('rejects invalid initial administrator emails', () => {
    expect(() => validateEnvironment({
      ...validEnvironment,
      INITIAL_ADMIN_EMAIL: 'not-an-email',
      INITIAL_ADMIN_PASSWORD: 'ValidAdminPassword123',
    })).toThrow('INITIAL_ADMIN_EMAIL must be a valid email address');
  });
});
