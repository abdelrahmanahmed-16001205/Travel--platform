import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordWithTokenDto,
  UpdateProfileDto,
  VerifyEmailDto,
} from './auth.dto';

const validRegister = {
  name: 'Nour Hassan',
  email: 'nour@example.test',
  password: 'Passw0rd123',
  termsAccepted: true,
};

async function errorsFor(cls: new () => object, value: unknown) {
  const object = plainToInstance(cls, value);
  const errors = await validate(object);
  return errors.flatMap((error) => Object.keys(error.constraints ?? {}));
}

describe('Auth DTO validation', () => {
  test.each([
    ['valid registration', validRegister, true],
    ['empty name', { ...validRegister, name: '' }, false],
    ['numeric name', { ...validRegister, name: 123 }, false],
    ['invalid email', { ...validRegister, email: 'not-an-email' }, false],
    ['missing email', { ...validRegister, email: undefined }, false],
    ['password without number', { ...validRegister, password: 'PasswordOnly' }, false],
    ['password without letter', { ...validRegister, password: '12345678' }, false],
    ['short password', { ...validRegister, password: 'Aa1' }, false],
    ['terms false is still a boolean', { ...validRegister, termsAccepted: false }, true],
    ['terms as string', { ...validRegister, termsAccepted: 'true' }, false],
  ])('RegisterDto: %s', async (_label, value, valid) => {
    const errors = await errorsFor(RegisterDto, value);
    expect(errors.length === 0).toBe(valid);
  });

  test.each([
    ['valid login', { email: 'user@example.test', password: 'anything' }, true],
    ['bad email', { email: 'bad', password: 'x' }, false],
    ['missing password', { email: 'user@example.test' }, false],
    ['numeric password', { email: 'user@example.test', password: 1234 }, false],
    ['empty object', {}, false],
  ])('LoginDto: %s', async (_label, value, valid) => {
    const errors = await errorsFor(LoginDto, value);
    expect(errors.length === 0).toBe(valid);
  });

  test.each([
    ['valid change', { currentPassword: 'old', newPassword: 'NewPass123' }, true],
    ['missing current', { newPassword: 'NewPass123' }, false],
    ['weak new password', { currentPassword: 'old', newPassword: 'weak' }, false],
    ['numeric new password', { currentPassword: 'old', newPassword: 12345678 }, false],
    ['empty object', {}, false],
  ])('ChangePasswordDto: %s', async (_label, value, valid) => {
    const errors = await errorsFor(ChangePasswordDto, value);
    expect(errors.length === 0).toBe(valid);
  });

  test.each([
    ['empty profile update', {}, true],
    ['valid name', { name: 'Sara' }, true],
    ['blank name', { name: '  ' }, true],
    ['numeric name', { name: 5 }, false],
    ['valid phone', { phone: '+123456789' }, true],
    ['numeric phone', { phone: 123 }, false],
    ['valid currency', { preferredCurrency: 'EGP' }, true],
    ['lowercase currency', { preferredCurrency: 'egp' }, false],
    ['two-letter currency', { preferredCurrency: 'EG' }, false],
    ['four-letter currency', { preferredCurrency: 'EGYY' }, false],
    ['all fields', { name: 'Sara', phone: '123', preferredCurrency: 'USD' }, true],
  ])('UpdateProfileDto: %s', async (_label, value, valid) => {
    const errors = await errorsFor(UpdateProfileDto, value);
    expect(errors.length === 0).toBe(valid);
  });

  test.each([
    ['valid token', { token: 'a'.repeat(30) }, true],
    ['short token', { token: 'short' }, false],
    ['missing token', {}, false],
  ])('VerifyEmailDto: %s', async (_label, value, valid) => {
    const errors = await errorsFor(VerifyEmailDto, value);
    expect(errors.length === 0).toBe(valid);
  });

  test.each([
    ['valid forgot', { email: 'a@b.test' }, true],
    ['invalid email', { email: 'bad' }, false],
    ['missing email', {}, false],
  ])('ForgotPasswordDto: %s', async (_label, value, valid) => {
    const errors = await errorsFor(ForgotPasswordDto, value);
    expect(errors.length === 0).toBe(valid);
  });

  test.each([
    ['valid reset', { token: 't'.repeat(30), newPassword: 'ResetPass123' }, true],
    ['short token', { token: 'short', newPassword: 'ResetPass123' }, false],
    ['weak password', { token: 't'.repeat(30), newPassword: 'weak' }, false],
    ['missing fields', {}, false],
  ])('ResetPasswordWithTokenDto: %s', async (_label, value, valid) => {
    const errors = await errorsFor(ResetPasswordWithTokenDto, value);
    expect(errors.length === 0).toBe(valid);
  });
});
