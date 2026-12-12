import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActivityAction,
  NotificationType,
  Prisma,
  SystemRole,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateTaskDto,
  MoveTaskDto,
  QueryTasksDto,
  UpdateTaskDto,
} from './dto/task.dto';

const taskInclude = {
  project: {
    select: { id: true, name: true, key: true, workspaceId: true },
  },
  assignee: {
    select: { id: true, fullName: true, email: true, avatarUrl: true },
  },
  reporter: {
    select: { id: true, fullName: true, email: true, avatarUrl: true },
  },
  _count: {
    select: { comments: true },
  },
} as const;

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
    private readonly notificationsService: NotificationsService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  private async ensureAssigneeInProject(
    projectId: string,
    workspaceId: string,
    assigneeId: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: assigneeId },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new BadRequestException('Assignee user not found or inactive');
    }

    const [projectMember, workspaceMember] = await Promise.all([
      this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: assigneeId } },
      }),
      this.prisma.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: assigneeId } },
      }),
    ]);

    if (!projectMember && !workspaceMember) {
      throw new BadRequestException(
        'Assignee must be a member of the project or workspace',
      );
    }
  }

  async findAll(user: AuthenticatedUser, query: QueryTasksDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    if (query.projectId) {
      await this.accessControl.assertProjectAccess(user, query.projectId);
    } else if (query.workspaceId) {
      await this.accessControl.assertWorkspaceAccess(user, query.workspaceId);
    }

    const accessFilter: Prisma.TaskWhereInput =
      user.role === SystemRole.ADMIN
        ? {}
        : {
            project: {
              OR: [
                { members: { some: { userId: user.id } } },
                {
                  workspace: {
                    OR: [
                      { ownerId: user.id },
                      {
                        members: {
                          some: {
                            userId: user.id,
                            role: {
                              in: [SystemRole.ADMIN, SystemRole.MANAGER],
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              ],
            },
          };

    const where: Prisma.TaskWhereInput = {
      ...accessFilter,
      ...(query.projectId ? { projectId: query.projectId } : {}),
      ...(query.workspaceId
        ? { project: { workspaceId: query.workspaceId } }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
      ...(query.overdue === 'true'
        ? {
            status: { not: TaskStatus.DONE },
            deadline: { lt: new Date() },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.task.findMany({
        where,
        include: taskInclude,
        orderBy: [{ status: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.task.count({ where }),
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

  async findOne(user: AuthenticatedUser, taskId: string) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        ...taskInclude,
        comments: {
          include: {
            author: {
              select: { id: true, fullName: true, email: true, avatarUrl: true, role: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!task) throw new NotFoundException('Task not found');

    const { isManager } = await this.accessControl.assertProjectAccess(
      user,
      task.projectId,
    );

    return {
      ...task,
      canEditDetails: isManager,
      canUpdateStatus: isManager || task.assigneeId === user.id,
    };
  }

  async create(user: AuthenticatedUser, dto: CreateTaskDto) {
    const { project } = await this.accessControl.assertProjectAccess(
      user,
      dto.projectId,
      true,
    );

    if (dto.assigneeId) {
      await this.ensureAssigneeInProject(
        project.id,
        project.workspaceId,
        dto.assigneeId,
      );
    }

    const status = dto.status ?? TaskStatus.TODO;

    const created = await this.prisma.$transaction(async (tx) => {
      const [maxNumAgg, maxPosAgg] = await Promise.all([
        tx.task.aggregate({
          where: { projectId: project.id },
          _max: { taskNumber: true },
        }),
        tx.task.aggregate({
          where: { projectId: project.id, status },
          _max: { position: true },
        }),
      ]);

      const taskNumber = (maxNumAgg._max.taskNumber ?? 0) + 1;
      const position = (maxPosAgg._max.position ?? 0) + 1000;
      const code = `${project.key}-${taskNumber}`;

      return tx.task.create({
        data: {
          projectId: project.id,
          taskNumber,
          code,
          title: dto.title.trim(),
          description: dto.description?.trim() ?? null,
          status,
          priority: dto.priority ?? TaskPriority.MEDIUM,
          position,
          deadline: dto.deadline ? new Date(dto.deadline) : null,
          completedAt: status === TaskStatus.DONE ? new Date() : null,
          assigneeId: dto.assigneeId ?? null,
          reporterId: user.id,
        },
        include: taskInclude,
      });
    });

    await this.activityLogs.log({
      workspaceId: project.workspaceId,
      projectId: project.id,
      taskId: created.id,
      actorId: user.id,
      action: ActivityAction.CREATED,
      entityType: 'TASK',
      entityId: created.id,
      metadata: {
        code: created.code,
        title: created.title,
        assigneeId: created.assigneeId,
      },
    });

    if (created.assigneeId && created.assigneeId !== user.id) {
      await this.notificationsService.createAndEmit({
        recipientId: created.assigneeId,
        actorId: user.id,
        type: NotificationType.TASK_ASSIGNED,
        title: `New task assigned: ${created.code}`,
        message: `${user.fullName} assigned "${created.title}" to you.`,
        entityType: 'TASK',
        entityId: created.id,
        projectId: project.id,
      });
    }

    this.notificationsService.emitProjectEvent(
      project.id,
      'task:created',
      created,
    );

    return created;
  }

  async update(user: AuthenticatedUser, taskId: string, dto: UpdateTaskDto) {
    const existing = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { project: true },
    });
    if (!existing) throw new NotFoundException('Task not found');

    const { isManager } = await this.accessControl.assertProjectAccess(
      user,
      existing.projectId,
    );

    const hasManagerOnlyFields =
      dto.title !== undefined ||
      dto.description !== undefined ||
      dto.priority !== undefined ||
      dto.deadline !== undefined ||
      dto.assigneeId !== undefined;

    if (!isManager) {
      if (existing.assigneeId !== user.id) {
        throw new ForbiddenException(
          'Members can only update status of tasks assigned to them',
        );
      }
      if (hasManagerOnlyFields) {
        throw new ForbiddenException(
          'Only project managers or admins can edit task details, assignees, priorities, or deadlines',
        );
      }
    }

    if (dto.assigneeId) {
      await this.ensureAssigneeInProject(
        existing.projectId,
        existing.project.workspaceId,
        dto.assigneeId,
      );
    }

    const nextStatus = dto.status ?? existing.status;
    const statusChanged = dto.status !== undefined && dto.status !== existing.status;
    const assigneeChanged =
      dto.assigneeId !== undefined && dto.assigneeId !== existing.assigneeId;

    let completedAt = existing.completedAt;
    if (statusChanged) {
      completedAt = nextStatus === TaskStatus.DONE ? new Date() : null;
    }

    const updated = await this.prisma.task.update({
      where: { id: taskId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description ? dto.description.trim() : null }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status, completedAt } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.deadline !== undefined
          ? {
              deadline: dto.deadline ? new Date(dto.deadline) : null,
              deadlineNotifiedAt: null,
            }
          : {}),
        ...(dto.assigneeId !== undefined
          ? { assigneeId: dto.assigneeId }
          : {}),
      },
      include: taskInclude,
    });

    await this.activityLogs.log({
      workspaceId: existing.project.workspaceId,
      projectId: existing.projectId,
      taskId: existing.id,
      actorId: user.id,
      action: statusChanged
        ? ActivityAction.STATUS_CHANGED
        : assigneeChanged
          ? ActivityAction.ASSIGNED
          : ActivityAction.UPDATED,
      entityType: 'TASK',
      entityId: existing.id,
      metadata: {
        code: existing.code,
        ...(statusChanged ? { from: existing.status, to: nextStatus } : {}),
        ...(assigneeChanged
          ? { fromAssignee: existing.assigneeId, toAssignee: dto.assigneeId }
          : {}),
      },
    });

    if (assigneeChanged && updated.assigneeId && updated.assigneeId !== user.id) {
      await this.notificationsService.createAndEmit({
        recipientId: updated.assigneeId,
        actorId: user.id,
        type: NotificationType.TASK_ASSIGNED,
        title: `Task assigned: ${updated.code}`,
        message: `${user.fullName} assigned "${updated.title}" to you.`,
        entityType: 'TASK',
        entityId: updated.id,
        projectId: updated.projectId,
      });
    }

    if (statusChanged) {
      const recipients = new Set<string>();
      if (updated.reporterId && updated.reporterId !== user.id) {
        recipients.add(updated.reporterId);
      }
      if (updated.assigneeId && updated.assigneeId !== user.id) {
        recipients.add(updated.assigneeId);
      }
      for (const recipientId of recipients) {
        await this.notificationsService.createAndEmit({
          recipientId,
          actorId: user.id,
          type: NotificationType.TASK_STATUS_CHANGED,
          title: `${updated.code} moved to ${updated.status}`,
          message: `${user.fullName} changed "${updated.title}" from ${existing.status} to ${updated.status}.`,
          entityType: 'TASK',
          entityId: updated.id,
          projectId: updated.projectId,
        });
      }
    }

    this.notificationsService.emitProjectEvent(
      updated.projectId,
      'task:updated',
      updated,
    );

    return updated;
  }

  async move(user: AuthenticatedUser, taskId: string, dto: MoveTaskDto) {
    const existing = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { project: true },
    });
    if (!existing) throw new NotFoundException('Task not found');

    const { isManager } = await this.accessControl.assertProjectAccess(
      user,
      existing.projectId,
    );

    if (!isManager && existing.assigneeId !== user.id) {
      throw new ForbiddenException(
        'Members can only move tasks assigned to them on the Kanban board',
      );
    }

    const statusChanged = dto.status !== existing.status;
    const completedAt = statusChanged
      ? dto.status === TaskStatus.DONE
        ? new Date()
        : null
      : existing.completedAt;

    const updated = await this.prisma.task.update({
      where: { id: taskId },
      data: {
        status: dto.status,
        position: dto.position,
        completedAt,
      },
      include: taskInclude,
    });

    if (statusChanged) {
      await this.activityLogs.log({
        workspaceId: existing.project.workspaceId,
        projectId: existing.projectId,
        taskId: existing.id,
        actorId: user.id,
        action: ActivityAction.STATUS_CHANGED,
        entityType: 'TASK',
        entityId: existing.id,
        metadata: {
          code: existing.code,
          from: existing.status,
          to: dto.status,
        },
      });

      const recipients = new Set<string>();
      if (updated.reporterId && updated.reporterId !== user.id) {
        recipients.add(updated.reporterId);
      }
      if (updated.assigneeId && updated.assigneeId !== user.id) {
        recipients.add(updated.assigneeId);
      }
      for (const recipientId of recipients) {
        await this.notificationsService.createAndEmit({
          recipientId,
          actorId: user.id,
          type: NotificationType.TASK_STATUS_CHANGED,
          title: `${updated.code} moved to ${updated.status}`,
          message: `${user.fullName} moved "${updated.title}" to ${updated.status}.`,
          entityType: 'TASK',
          entityId: updated.id,
          projectId: updated.projectId,
        });
      }
    }

    this.notificationsService.emitProjectEvent(
      updated.projectId,
      'task:moved',
      updated,
    );

    return updated;
  }

  async remove(user: AuthenticatedUser, taskId: string) {
    const existing = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { project: true },
    });
    if (!existing) throw new NotFoundException('Task not found');

    await this.accessControl.assertProjectAccess(
      user,
      existing.projectId,
      true,
    );

    await this.prisma.task.delete({ where: { id: taskId } });

    await this.activityLogs.log({
      workspaceId: existing.project.workspaceId,
      projectId: existing.projectId,
      actorId: user.id,
      action: ActivityAction.DELETED,
      entityType: 'TASK',
      entityId: taskId,
      metadata: { code: existing.code, title: existing.title },
    });

    this.notificationsService.emitProjectEvent(
      existing.projectId,
      'task:deleted',
      { id: taskId, projectId: existing.projectId },
    );

    return { deleted: true, id: taskId };
  }
}
