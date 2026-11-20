import { validateEnvironment } from './env.validation';

const base = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/travel',
  JWT_SECRET: 'a'.repeat(48),
  JWT_REFRESH_SECRET: 'b'.repeat(48),
};

describe('validateEnvironment extended cases', () => {
  test.each([
    ['mongodb uri', base, true],
    ['mongodb+srv uri', { ...base, MONGODB_URI: 'mongodb+srv://user:pass@cluster/db' }, true],
    ['http uri', { ...base, MONGODB_URI: 'http://localhost/db' }, false],
    ['placeholder uri', { ...base, MONGODB_URI: 'mongodb+srv://<user>@<host>/db' }, false],
    ['empty uri', { ...base, MONGODB_URI: '' }, false],
    ['numeric uri', { ...base, MONGODB_URI: 123 }, false],
    ['short jwt', { ...base, JWT_SECRET: 'short' }, false],
    ['empty jwt', { ...base, JWT_SECRET: '' }, false],
    ['placeholder jwt', { ...base, JWT_SECRET: 'replace-this-with-a-real-secret-value-123' }, false],
    ['whitespace jwt', { ...base, JWT_SECRET: ' ' + 'a'.repeat(48) }, false],
    ['numeric jwt', { ...base, JWT_SECRET: 12345678901234567890123456789012 }, false],
    ['short refresh', { ...base, JWT_REFRESH_SECRET: 'short' }, false],
    ['same secrets', { ...base, JWT_REFRESH_SECRET: base.JWT_SECRET }, false],
    ['admin email only', { ...base, INITIAL_ADMIN_EMAIL: 'admin@example.test' }, false],
    ['admin password only', { ...base, INITIAL_ADMIN_PASSWORD: 'AdminPass123!' }, false],
    ['valid admin', { ...base, INITIAL_ADMIN_EMAIL: 'ADMIN@Example.Test', INITIAL_ADMIN_PASSWORD: 'AdminPass123!' }, true],
    ['short admin password', { ...base, INITIAL_ADMIN_EMAIL: 'admin@example.test', INITIAL_ADMIN_PASSWORD: 'short' }, false],
    ['admin password no number', { ...base, INITIAL_ADMIN_EMAIL: 'admin@example.test', INITIAL_ADMIN_PASSWORD: 'OnlyLettersHere' }, false],
    ['bad admin email', { ...base, INITIAL_ADMIN_EMAIL: 'bad', INITIAL_ADMIN_PASSWORD: 'AdminPass123!' }, false],
  ])('%s', (_label, value, valid) => {
    if (valid) expect(() => validateEnvironment(value)).not.toThrow();
    else expect(() => validateEnvironment(value)).toThrow();
  });

  it('normalizes the admin email', () => {
    const result = validateEnvironment({
      ...base,
      INITIAL_ADMIN_EMAIL: '  ADMIN@Example.Test  ',
      INITIAL_ADMIN_PASSWORD: 'AdminPass123!',
    });
    expect(result.INITIAL_ADMIN_EMAIL).toBe('admin@example.test');
  });

  it('preserves unrelated configuration keys', () => {
    const result = validateEnvironment({ ...base, PORT: 4000, CUSTOM_FLAG: true });
    expect(result).toMatchObject({ PORT: 4000, CUSTOM_FLAG: true });
  });
});
