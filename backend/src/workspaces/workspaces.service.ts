import { BadRequestException, Injectable } from '@nestjs/common';
import { ActivityAction, SystemRole } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateWorkspaceDto, UpdateWorkspaceDto } from './dto/workspace.dto';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  private slugify(name: string): string {
    const base = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const suffix = Math.random().toString(36).slice(2, 6);
    return `${base || 'workspace'}-${suffix}`;
  }

  async findAllForUser(user: AuthenticatedUser) {
    const where =
      user.role === SystemRole.ADMIN
        ? {}
        : {
            OR: [
              { ownerId: user.id },
              { members: { some: { userId: user.id } } },
            ],
          };

    return this.prisma.workspace.findMany({
      where,
      include: {
        owner: {
          select: { id: true, fullName: true, email: true, avatarUrl: true },
        },
        _count: {
          select: { members: true, projects: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(user: AuthenticatedUser, workspaceId: string) {
    await this.accessControl.assertWorkspaceAccess(user, workspaceId);

    return this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        owner: {
          select: { id: true, fullName: true, email: true, avatarUrl: true },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                fullName: true,
                avatarUrl: true,
                role: true,
                isActive: true,
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
        projects: {
          include: {
            _count: { select: { tasks: true, members: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async create(user: AuthenticatedUser, dto: CreateWorkspaceDto) {
    const workspace = await this.prisma.workspace.create({
      data: {
        name: dto.name.trim(),
        slug: this.slugify(dto.name),
        description: dto.description?.trim() ?? null,
        ownerId: user.id,
        members: {
          create: {
            userId: user.id,
            role:
              user.role === SystemRole.ADMIN
                ? SystemRole.ADMIN
                : SystemRole.MANAGER,
          },
        },
      },
      include: {
        owner: {
          select: { id: true, fullName: true, email: true, avatarUrl: true },
        },
        _count: { select: { members: true, projects: true } },
      },
    });

    await this.activityLogs.log({
      workspaceId: workspace.id,
      actorId: user.id,
      action: ActivityAction.CREATED,
      entityType: 'WORKSPACE',
      entityId: workspace.id,
      metadata: { name: workspace.name },
    });

    return workspace;
  }

  async update(
    user: AuthenticatedUser,
    workspaceId: string,
    dto: UpdateWorkspaceDto,
  ) {
    await this.accessControl.assertWorkspaceAccess(user, workspaceId, true);

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
      },
      include: {
        owner: {
          select: { id: true, fullName: true, email: true, avatarUrl: true },
        },
        _count: { select: { members: true, projects: true } },
      },
    });

    await this.activityLogs.log({
      workspaceId,
      actorId: user.id,
      action: ActivityAction.UPDATED,
      entityType: 'WORKSPACE',
      entityId: workspaceId,
      metadata: { fields: Object.keys(dto) },
    });

    return updated;
  }

  async remove(user: AuthenticatedUser, workspaceId: string) {
    await this.accessControl.assertWorkspaceAccess(user, workspaceId, true);

    const projectCount = await this.prisma.project.count({
      where: { workspaceId },
    });
    if (projectCount > 0) {
      throw new BadRequestException(
        'Cannot delete workspace while projects still exist. Delete or archive projects first.',
      );
    }

    await this.prisma.workspace.delete({ where: { id: workspaceId } });

    await this.activityLogs.log({
      actorId: user.id,
      action: ActivityAction.DELETED,
      entityType: 'WORKSPACE',
      entityId: workspaceId,
    });

    return { deleted: true, id: workspaceId };
  }
}
