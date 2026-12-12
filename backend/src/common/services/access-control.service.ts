import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProjectRole, SystemRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../types/authenticated-user.type';

@Injectable()
export class AccessControlService {
  constructor(private readonly prisma: PrismaService) {}

  async assertWorkspaceAccess(
    user: AuthenticatedUser,
    workspaceId: string,
    requireManager = false,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }

    if (user.role === SystemRole.ADMIN) {
      return { workspace, membershipRole: SystemRole.ADMIN };
    }

    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId: user.id },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You are not a member of this workspace');
    }

    const isWorkspaceManager =
      workspace.ownerId === user.id ||
      membership.role === SystemRole.ADMIN ||
      membership.role === SystemRole.MANAGER;

    if (requireManager && !isWorkspaceManager) {
      throw new ForbiddenException(
        'Workspace manager or admin permission is required',
      );
    }

    return {
      workspace,
      membershipRole:
        workspace.ownerId === user.id ? SystemRole.MANAGER : membership.role,
    };
  }

  async assertProjectAccess(
    user: AuthenticatedUser,
    projectId: string,
    requireManager = false,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { workspace: true },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    if (user.role === SystemRole.ADMIN) {
      return {
        project,
        isManager: true,
      };
    }

    const [workspaceMembership, projectMembership] = await Promise.all([
      this.prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: project.workspaceId,
            userId: user.id,
          },
        },
      }),
      this.prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: user.id,
          },
        },
      }),
    ]);

    const isWorkspaceManager =
      project.workspace.ownerId === user.id ||
      workspaceMembership?.role === SystemRole.ADMIN ||
      workspaceMembership?.role === SystemRole.MANAGER;

    const isProjectManager = projectMembership?.role === ProjectRole.MANAGER;
    const isManager = isWorkspaceManager || isProjectManager;

    if (!projectMembership && !isWorkspaceManager) {
      throw new ForbiddenException('You do not have access to this project');
    }

    if (requireManager && !isManager) {
      throw new ForbiddenException(
        'Project manager or workspace manager permission is required',
      );
    }

    return {
      project,
      isManager,
    };
  }
}
