import { Injectable } from '@nestjs/common';
import { ActivityAction, Prisma, SystemRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { AccessControlService } from '../common/services/access-control.service';

export interface LogActivityInput {
  workspaceId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  actorId: string;
  action: ActivityAction;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class ActivityLogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
  ) {}

  async log(input: LogActivityInput): Promise<void> {
    await this.prisma.activityLog.create({
      data: {
        workspaceId: input.workspaceId ?? null,
        projectId: input.projectId ?? null,
        taskId: input.taskId ?? null,
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: input.metadata ?? Prisma.JsonNull,
      },
    });
  }

  async findLogs(
    user: AuthenticatedUser,
    query: {
      workspaceId?: string;
      projectId?: string;
      taskId?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    if (query.projectId) {
      await this.accessControl.assertProjectAccess(user, query.projectId);
    } else if (query.workspaceId) {
      await this.accessControl.assertWorkspaceAccess(user, query.workspaceId);
    }

    const where: Prisma.ActivityLogWhereInput = {};
    if (query.workspaceId) where.workspaceId = query.workspaceId;
    if (query.projectId) where.projectId = query.projectId;
    if (query.taskId) where.taskId = query.taskId;

    if (!query.projectId && !query.workspaceId && user.role !== SystemRole.ADMIN) {
      where.OR = [
        { actorId: user.id },
        {
          workspace: {
            members: { some: { userId: user.id } },
          },
        },
        {
          project: {
            members: { some: { userId: user.id } },
          },
        },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        include: {
          actor: {
            select: { id: true, fullName: true, email: true, avatarUrl: true, role: true },
          },
          project: {
            select: { id: true, name: true, key: true },
          },
          task: {
            select: { id: true, code: true, title: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.activityLog.count({ where }),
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
}
