import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../enums/role.enum';
import { RolesGuard } from './roles.guard';

function contextWith(user: unknown) {
  return {
    getHandler: () => () => undefined,
    getClass: () => class Test {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guardWith(required: Role[] | undefined) {
  const reflector = { getAllAndOverride: jest.fn().mockReturnValue(required) } as unknown as Reflector;
  return new RolesGuard(reflector);
}

describe('RolesGuard', () => {
  const allowed: Array<[string, Role[], unknown]> = [
    ['no required roles', undefined, undefined],
    ['empty required roles', [], undefined],
    ['admin allowed', [Role.ADMIN], { role: Role.ADMIN }],
    ['user allowed', [Role.USER], { role: Role.USER }],
    ['airline moderator allowed', [Role.AIRLINE_MODERATOR], { role: Role.AIRLINE_MODERATOR }],
    ['hotel moderator allowed', [Role.HOTEL_MODERATOR], { role: Role.HOTEL_MODERATOR }],
    ['admin or user allowed admin', [Role.ADMIN, Role.USER], { role: Role.ADMIN }],
    ['admin or user allowed user', [Role.ADMIN, Role.USER], { role: Role.USER }],
    ['moderator list hotel', [Role.AIRLINE_MODERATOR, Role.HOTEL_MODERATOR], { role: Role.HOTEL_MODERATOR }],
    ['moderator list airline', [Role.AIRLINE_MODERATOR, Role.HOTEL_MODERATOR], { role: Role.AIRLINE_MODERATOR }],
  ];

  test.each(allowed)('%s', (_label, required, user) => {
    expect(guardWith(required).canActivate(contextWith(user))).toBe(true);
  });

  const denied: Array<[string, Role[], unknown]> = [
    ['missing user', [Role.ADMIN], undefined],
    ['null user', [Role.ADMIN], null],
    ['wrong role', [Role.ADMIN], { role: Role.USER }],
    ['user cannot access admin', [Role.ADMIN], { role: Role.USER }],
    ['hotel mod cannot access airline', [Role.AIRLINE_MODERATOR], { role: Role.HOTEL_MODERATOR }],
    ['airline mod cannot access hotel', [Role.HOTEL_MODERATOR], { role: Role.AIRLINE_MODERATOR }],
    ['user role missing', [Role.USER], {}],
    ['unknown string role', [Role.ADMIN], { role: 'superadmin' }],
  ];

  test.each(denied)('%s', (_label, required, user) => {
    expect(() => guardWith(required).canActivate(contextWith(user))).toThrow(ForbiddenException);
  });
});
