import { jest } from '@jest/globals';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SystemRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    refreshToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let jwtService: JwtService;
  let configService: ConfigService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      refreshToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    jwtService = new JwtService({});
    configService = {
      getOrThrow: jest.fn((key: string) =>
        key === 'JWT_ACCESS_SECRET' ? 'test-access-secret' : 'test-refresh-secret',
      ),
      get: jest.fn((key: string) =>
        key === 'JWT_ACCESS_EXPIRES_IN' ? '15m' : '7d',
      ),
    } as unknown as ConfigService;

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      configService,
    );
  });

  it('registers a new member and issues tokens', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'user-1',
      email: 'new@pms.dev',
      fullName: 'New User',
      role: SystemRole.MEMBER,
      avatarUrl: null,
    });
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const res = await service.register({
      email: 'new@pms.dev',
      password: 'Password123!',
      fullName: 'New User',
    });

    expect(res.accessToken).toBeDefined();
    expect(res.refreshToken).toBeDefined();
    expect(res.user.role).toBe(SystemRole.MEMBER);
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('throws ConflictException when registering duplicate email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(
      service.register({
        email: 'dup@pms.dev',
        password: 'Password123!',
        fullName: 'Dup',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws UnauthorizedException for wrong password on login', async () => {
    const hash = await bcrypt.hash('CorrectPass123!', 10);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'u@pms.dev',
      passwordHash: hash,
      isActive: true,
      role: SystemRole.MEMBER,
    });

    await expect(
      service.login({ email: 'u@pms.dev', password: 'WrongPassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rotates refresh token and revokes the previous token', async () => {
    const validRefresh = await jwtService.signAsync(
      { sub: 'user-1', email: 'u@pms.dev', role: SystemRole.MEMBER },
      { secret: 'test-refresh-secret', expiresIn: '7d' },
    );

    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-old',
      userId: 'user-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user-1',
        email: 'u@pms.dev',
        fullName: 'User One',
        role: SystemRole.MEMBER,
        avatarUrl: null,
        isActive: true,
      },
    });
    prisma.refreshToken.update.mockResolvedValue({});
    prisma.refreshToken.create.mockResolvedValue({});

    const rotated = await service.refresh(validRefresh);
    expect(rotated.accessToken).toBeDefined();
    expect(rotated.refreshToken).toBeDefined();
    expect(prisma.refreshToken.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rt-old' },
      }),
    );
  });

  it('rejects revoked refresh token', async () => {
    const validRefresh = await jwtService.signAsync(
      { sub: 'user-1' },
      { secret: 'test-refresh-secret', expiresIn: '7d' },
    );

    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-revoked',
      userId: 'user-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      user: { isActive: true },
    });

    await expect(service.refresh(validRefresh)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
