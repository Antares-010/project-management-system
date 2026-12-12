import { ConflictException, Injectable } from '@nestjs/common';
import {
  ActivityAction,
  Prisma,
  ProjectRole,
  ProjectStatus,
  SystemRole,
  TaskStatus,
} from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateProjectDto, UpdateProjectDto } from './dto/project.dto';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async findAll(
    user: AuthenticatedUser,
    query: { workspaceId?: string; status?: ProjectStatus; search?: string },
  ) {
    if (query.workspaceId) {
      await this.accessControl.assertWorkspaceAccess(user, query.workspaceId);
    }

    const accessFilter: Prisma.ProjectWhereInput =
      user.role === SystemRole.ADMIN
        ? {}
        : {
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
                          role: { in: [SystemRole.ADMIN, SystemRole.MANAGER] },
                        },
                      },
                    },
                  ],
                },
              },
            ],
          };

    const where: Prisma.ProjectWhereInput = {
      ...accessFilter,
      ...(query.workspaceId ? { workspaceId: query.workspaceId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { key: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const projects = await this.prisma.project.findMany({
      where,
      include: {
        workspace: { select: { id: true, name: true, slug: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { members: true, tasks: true } },
        tasks: {
          select: { status: true, deadline: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    return projects.map(({ tasks, ...project }) => {
      const totalTasks = tasks.length;
      const completedTasks = tasks.filter(
        (t) => t.status === TaskStatus.DONE,
      ).length;
      const overdueTasks = tasks.filter(
        (t) =>
          t.status !== TaskStatus.DONE && t.deadline && t.deadline < now,
      ).length;
      return {
        ...project,
        stats: {
          totalTasks,
          completedTasks,
          overdueTasks,
          completionRate:
            totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
        },
      };
    });
  }

  async findOne(user: AuthenticatedUser, projectId: string) {
    const { isManager } = await this.accessControl.assertProjectAccess(
      user,
      projectId,
    );

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        workspace: { select: { id: true, name: true, slug: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                fullName: true,
                avatarUrl: true,
                role: true,
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
        _count: { select: { tasks: true, members: true } },
      },
    });

    return {
      ...project,
      canManage: isManager,
    };
  }

  async create(user: AuthenticatedUser, dto: CreateProjectDto) {
    await this.accessControl.assertWorkspaceAccess(user, dto.workspaceId, true);

    const normalizedKey = dto.key.trim().toUpperCase();
    const existing = await this.prisma.project.findUnique({
      where: {
        workspaceId_key: {
          workspaceId: dto.workspaceId,
          key: normalizedKey,
        },
      },
    });
    if (existing) {
      throw new ConflictException(
        `Project key "${normalizedKey}" already exists in this workspace`,
      );
    }

    const project = await this.prisma.project.create({
      data: {
        workspaceId: dto.workspaceId,
        name: dto.name.trim(),
        key: normalizedKey,
        description: dto.description?.trim() ?? null,
        status: dto.status ?? ProjectStatus.ACTIVE,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        createdById: user.id,
        members: {
          create: {
            userId: user.id,
            role: ProjectRole.MANAGER,
          },
        },
      },
      include: {
        workspace: { select: { id: true, name: true, slug: true } },
        _count: { select: { members: true, tasks: true } },
      },
    });

    await this.activityLogs.log({
      workspaceId: dto.workspaceId,
      projectId: project.id,
      actorId: user.id,
      action: ActivityAction.CREATED,
      entityType: 'PROJECT',
      entityId: project.id,
      metadata: { key: project.key, name: project.name },
    });

    return project;
  }

  async update(
    user: AuthenticatedUser,
    projectId: string,
    dto: UpdateProjectDto,
  ) {
    const { project } = await this.accessControl.assertProjectAccess(
      user,
      projectId,
      true,
    );

    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.endDate !== undefined
          ? { endDate: dto.endDate ? new Date(dto.endDate) : null }
          : {}),
      },
      include: {
        workspace: { select: { id: true, name: true, slug: true } },
        _count: { select: { members: true, tasks: true } },
      },
    });

    await this.activityLogs.log({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: ActivityAction.UPDATED,
      entityType: 'PROJECT',
      entityId: projectId,
      metadata: { fields: Object.keys(dto) },
    });

    return updated;
  }

  async remove(user: AuthenticatedUser, projectId: string) {
    const { project } = await this.accessControl.assertProjectAccess(
      user,
      projectId,
      true,
    );

    await this.prisma.project.delete({ where: { id: projectId } });

    await this.activityLogs.log({
      workspaceId: project.workspaceId,
      actorId: user.id,
      action: ActivityAction.DELETED,
      entityType: 'PROJECT',
      entityId: projectId,
      metadata: { key: project.key, name: project.name },
    });

    return { deleted: true, id: projectId };
  }
}
