import { jest } from '@jest/globals';
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SystemRole } from '@prisma/client';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  const createMockContext = (role?: SystemRole): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: role ? { id: 'u1', email: 'a@b.c', role } : undefined,
        }),
      }),
    }) as unknown as ExecutionContext;

  it('allows access when no roles metadata is defined', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(createMockContext(SystemRole.MEMBER))).toBe(true);
  });

  it('allows access when user has required role', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([SystemRole.ADMIN, SystemRole.MANAGER]);
    expect(guard.canActivate(createMockContext(SystemRole.MANAGER))).toBe(true);
  });

  it('throws ForbiddenException when user lacks required role', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([SystemRole.ADMIN]);
    expect(() => guard.canActivate(createMockContext(SystemRole.MEMBER))).toThrow(
      ForbiddenException,
    );
  });

  it('throws ForbiddenException when user is missing from request', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([SystemRole.MEMBER]);
    expect(() => guard.canActivate(createMockContext(undefined))).toThrow(
      ForbiddenException,
    );
  });
});
