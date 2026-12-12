import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityAction, SystemRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AdminCreateUserDto, AdminUpdateUserDto } from './dto/admin-user.dto';
import type { ChangePasswordDto, UpdateProfileDto } from './dto/update-profile.dto';

const userSafeSelect = {
  id: true,
  email: true,
  fullName: true,
  avatarUrl: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  preference: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: userSafeSelect,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
        ...(dto.realtimeNotifications !== undefined ||
        dto.deadlineReminders !== undefined ||
        dto.timezone !== undefined
          ? {
              preference: {
                upsert: {
                  create: {
                    realtimeNotifications: dto.realtimeNotifications ?? true,
                    deadlineReminders: dto.deadlineReminders ?? true,
                    timezone: dto.timezone ?? 'Asia/Ho_Chi_Minh',
                  },
                  update: {
                    ...(dto.realtimeNotifications !== undefined
                      ? { realtimeNotifications: dto.realtimeNotifications }
                      : {}),
                    ...(dto.deadlineReminders !== undefined
                      ? { deadlineReminders: dto.deadlineReminders }
                      : {}),
                    ...(dto.timezone !== undefined
                      ? { timezone: dto.timezone }
                      : {}),
                  },
                },
              },
            }
          : {}),
      },
      select: userSafeSelect,
    });

    await this.activityLogs.log({
      actorId: userId,
      action: ActivityAction.UPDATED,
      entityType: 'USER',
      entityId: userId,
      metadata: { fields: Object.keys(dto) },
    });

    return user;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { updated: true };
  }

  async searchUsers(query: string) {
    const q = query.trim();
    return this.prisma.user.findMany({
      where: {
        isActive: true,
        ...(q
          ? {
              OR: [
                { email: { contains: q, mode: 'insensitive' } },
                { fullName: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        avatarUrl: true,
        role: true,
      },
      take: 25,
      orderBy: { fullName: 'asc' },
    });
  }

  async findAllForAdmin(params: {
    search?: string;
    role?: SystemRole;
    page?: number;
    limit?: number;
  }) {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const where = {
      ...(params.role ? { role: params.role } : {}),
      ...(params.search
        ? {
            OR: [
              { email: { contains: params.search, mode: 'insensitive' as const } },
              {
                fullName: {
                  contains: params.search,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: userSafeSelect,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async adminCreateUser(actorId: string, dto: AdminCreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: dto.fullName.trim(),
        role: dto.role ?? SystemRole.MEMBER,
        preference: {
          create: {
            realtimeNotifications: true,
            deadlineReminders: true,
            timezone: 'Asia/Ho_Chi_Minh',
          },
        },
      },
      select: userSafeSelect,
    });

    await this.activityLogs.log({
      actorId,
      action: ActivityAction.CREATED,
      entityType: 'USER',
      entityId: created.id,
      metadata: { email: created.email, role: created.role },
    });

    return created;
  }

  async adminUpdateUser(
    actorId: string,
    targetUserId: string,
    dto: AdminUpdateUserDto,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!existing) throw new NotFoundException('User not found');

    if (actorId === targetUserId && dto.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own account');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      select: userSafeSelect,
    });

    if (dto.isActive === false) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.activityLogs.log({
      actorId,
      action:
        dto.role && dto.role !== existing.role
          ? ActivityAction.ROLE_CHANGED
          : ActivityAction.UPDATED,
      entityType: 'USER',
      entityId: targetUserId,
      metadata: { fields: Object.keys(dto) },
    });

    return updated;
  }

  async deactivateUser(actorId: string, targetUserId: string) {
    return this.adminUpdateUser(actorId, targetUserId, { isActive: false });
  }
}
