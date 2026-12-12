import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActivityAction,
  NotificationType,
  ProjectRole,
  SystemRole,
} from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AddProjectMemberDto,
  AddWorkspaceMemberDto,
  UpdateProjectMemberRoleDto,
  UpdateWorkspaceMemberRoleDto,
} from './dto/member.dto';

const memberUserSelect = {
  id: true,
  email: true,
  fullName: true,
  avatarUrl: true,
  role: true,
  isActive: true,
} as const;

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
    private readonly notificationsService: NotificationsService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  private async resolveTargetUser(userId?: string, email?: string) {
    if (!userId && !email) {
      throw new BadRequestException('Either userId or email must be provided');
    }
    const target = await this.prisma.user.findUnique({
      where: userId ? { id: userId } : { email: email!.trim().toLowerCase() },
      select: memberUserSelect,
    });
    if (!target || !target.isActive) {
      throw new NotFoundException('Active target user not found');
    }
    return target;
  }

  async listWorkspaceMembers(user: AuthenticatedUser, workspaceId: string) {
    await this.accessControl.assertWorkspaceAccess(user, workspaceId);
    return this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: { user: { select: memberUserSelect } },
      orderBy: { joinedAt: 'asc' },
    });
  }

  async addWorkspaceMember(
    user: AuthenticatedUser,
    workspaceId: string,
    dto: AddWorkspaceMemberDto,
  ) {
    await this.accessControl.assertWorkspaceAccess(user, workspaceId, true);
    const target = await this.resolveTargetUser(dto.userId, dto.email);

    const existing = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: target.id } },
    });
    if (existing) {
      throw new ConflictException('User is already a member of this workspace');
    }

    const role = dto.role ?? SystemRole.MEMBER;
    if (role === SystemRole.ADMIN && user.role !== SystemRole.ADMIN) {
      throw new BadRequestException('Only system admins can assign ADMIN role');
    }

    const member = await this.prisma.workspaceMember.create({
      data: {
        workspaceId,
        userId: target.id,
        role,
      },
      include: { user: { select: memberUserSelect } },
    });

    await this.activityLogs.log({
      workspaceId,
      actorId: user.id,
      action: ActivityAction.MEMBER_ADDED,
      entityType: 'WORKSPACE_MEMBER',
      entityId: member.id,
      metadata: { targetUserId: target.id, email: target.email, role },
    });

    return member;
  }

  async updateWorkspaceMemberRole(
    user: AuthenticatedUser,
    workspaceId: string,
    targetUserId: string,
    dto: UpdateWorkspaceMemberRoleDto,
  ) {
    const { workspace } = await this.accessControl.assertWorkspaceAccess(
      user,
      workspaceId,
      true,
    );

    if (workspace.ownerId === targetUserId) {
      throw new BadRequestException('Cannot change role of workspace owner');
    }

    if (dto.role === SystemRole.ADMIN && user.role !== SystemRole.ADMIN) {
      throw new BadRequestException('Only system admins can assign ADMIN role');
    }

    const existing = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    });
    if (!existing) {
      throw new NotFoundException('Workspace member not found');
    }

    const updated = await this.prisma.workspaceMember.update({
      where: { id: existing.id },
      data: { role: dto.role },
      include: { user: { select: memberUserSelect } },
    });

    await this.activityLogs.log({
      workspaceId,
      actorId: user.id,
      action: ActivityAction.ROLE_CHANGED,
      entityType: 'WORKSPACE_MEMBER',
      entityId: updated.id,
      metadata: { targetUserId, from: existing.role, to: dto.role },
    });

    return updated;
  }

  async removeWorkspaceMember(
    user: AuthenticatedUser,
    workspaceId: string,
    targetUserId: string,
  ) {
    const { workspace } = await this.accessControl.assertWorkspaceAccess(
      user,
      workspaceId,
      true,
    );

    if (workspace.ownerId === targetUserId) {
      throw new BadRequestException('Cannot remove workspace owner');
    }

    const existing = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    });
    if (!existing) {
      throw new NotFoundException('Workspace member not found');
    }

    await this.prisma.workspaceMember.delete({ where: { id: existing.id } });

    await this.activityLogs.log({
      workspaceId,
      actorId: user.id,
      action: ActivityAction.MEMBER_REMOVED,
      entityType: 'WORKSPACE_MEMBER',
      entityId: existing.id,
      metadata: { targetUserId },
    });

    return { removed: true, userId: targetUserId };
  }

  async listProjectMembers(user: AuthenticatedUser, projectId: string) {
    await this.accessControl.assertProjectAccess(user, projectId);
    return this.prisma.projectMember.findMany({
      where: { projectId },
      include: { user: { select: memberUserSelect } },
      orderBy: { joinedAt: 'asc' },
    });
  }

  async addProjectMember(
    user: AuthenticatedUser,
    projectId: string,
    dto: AddProjectMemberDto,
  ) {
    const { project } = await this.accessControl.assertProjectAccess(
      user,
      projectId,
      true,
    );
    const target = await this.resolveTargetUser(dto.userId, dto.email);

    const existing = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: target.id } },
    });
    if (existing) {
      throw new ConflictException('User is already a member of this project');
    }

    // Ensure user is also a member of the parent workspace
    await this.prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: project.workspaceId,
          userId: target.id,
        },
      },
      update: {},
      create: {
        workspaceId: project.workspaceId,
        userId: target.id,
        role: SystemRole.MEMBER,
      },
    });

    const role = dto.role ?? ProjectRole.MEMBER;
    const member = await this.prisma.projectMember.create({
      data: {
        projectId,
        userId: target.id,
        role,
      },
      include: { user: { select: memberUserSelect } },
    });

    await this.activityLogs.log({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: ActivityAction.MEMBER_ADDED,
      entityType: 'PROJECT_MEMBER',
      entityId: member.id,
      metadata: { targetUserId: target.id, email: target.email, role },
    });

    if (target.id !== user.id) {
      await this.notificationsService.createAndEmit({
        recipientId: target.id,
        actorId: user.id,
        type: NotificationType.PROJECT_MEMBER_ADDED,
        title: `Added to project ${project.key}`,
        message: `${user.fullName} added you to "${project.name}" as ${role}.`,
        entityType: 'PROJECT',
        entityId: projectId,
        projectId,
      });
    }

    this.notificationsService.emitProjectEvent(projectId, 'project:member_added', member);
    return member;
  }

  async updateProjectMemberRole(
    user: AuthenticatedUser,
    projectId: string,
    targetUserId: string,
    dto: UpdateProjectMemberRoleDto,
  ) {
    const { project } = await this.accessControl.assertProjectAccess(
      user,
      projectId,
      true,
    );

    const existing = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: targetUserId } },
    });
    if (!existing) {
      throw new NotFoundException('Project member not found');
    }

    const updated = await this.prisma.projectMember.update({
      where: { id: existing.id },
      data: { role: dto.role },
      include: { user: { select: memberUserSelect } },
    });

    await this.activityLogs.log({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: ActivityAction.ROLE_CHANGED,
      entityType: 'PROJECT_MEMBER',
      entityId: updated.id,
      metadata: { targetUserId, from: existing.role, to: dto.role },
    });

    return updated;
  }

  async removeProjectMember(
    user: AuthenticatedUser,
    projectId: string,
    targetUserId: string,
  ) {
    const { project } = await this.accessControl.assertProjectAccess(
      user,
      projectId,
      true,
    );

    if (project.createdById === targetUserId) {
      throw new BadRequestException('Cannot remove project creator');
    }

    const existing = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: targetUserId } },
    });
    if (!existing) {
      throw new NotFoundException('Project member not found');
    }

    await this.prisma.projectMember.delete({ where: { id: existing.id } });

    await this.activityLogs.log({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: ActivityAction.MEMBER_REMOVED,
      entityType: 'PROJECT_MEMBER',
      entityId: existing.id,
      metadata: { targetUserId },
    });

    return { removed: true, userId: targetUserId };
  }
}
