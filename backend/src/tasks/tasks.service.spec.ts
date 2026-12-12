import { jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { SystemRole, TaskPriority, TaskStatus } from '@prisma/client';
import type { ActivityLogsService } from '../activity-logs/activity-logs.service';
import type { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { TasksService } from './tasks.service';

describe('TasksService RBAC & Workflow', () => {
  let service: TasksService;
  let prisma: {
    task: { findUnique: jest.Mock; update: jest.Mock; delete: jest.Mock };
    $transaction: jest.Mock;
  };
  let accessControl: { assertProjectAccess: jest.Mock };
  let notificationsService: {
    createAndEmit: jest.Mock;
    emitProjectEvent: jest.Mock;
  };
  let activityLogs: { log: jest.Mock };

  const memberUser: AuthenticatedUser = {
    id: 'member-1',
    email: 'member@pms.dev',
    fullName: 'Member One',
    role: SystemRole.MEMBER,
    avatarUrl: null,
  };

  const managerUser: AuthenticatedUser = {
    id: 'manager-1',
    email: 'manager@pms.dev',
    fullName: 'Manager One',
    role: SystemRole.MANAGER,
    avatarUrl: null,
  };

  beforeEach(() => {
    prisma = {
      task: {
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    accessControl = {
      assertProjectAccess: jest.fn(),
    };
    notificationsService = {
      createAndEmit: jest.fn(),
      emitProjectEvent: jest.fn(),
    };
    activityLogs = {
      log: jest.fn(),
    };

    service = new TasksService(
      prisma as unknown as PrismaService,
      accessControl as unknown as AccessControlService,
      notificationsService as unknown as NotificationsService,
      activityLogs as unknown as ActivityLogsService,
    );
  });

  it('prevents a MEMBER from updating details/deadline on their task', async () => {
    prisma.task.findUnique.mockResolvedValue({
      id: 'task-1',
      projectId: 'proj-1',
      code: 'CORE-1',
      assigneeId: memberUser.id,
      status: TaskStatus.TODO,
      project: { id: 'proj-1', workspaceId: 'ws-1' },
    });
    accessControl.assertProjectAccess.mockResolvedValue({ isManager: false });

    await expect(
      service.update(memberUser, 'task-1', {
        priority: TaskPriority.URGENT,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents a MEMBER from moving tasks not assigned to them', async () => {
    prisma.task.findUnique.mockResolvedValue({
      id: 'task-2',
      projectId: 'proj-1',
      code: 'CORE-2',
      assigneeId: 'other-user',
      status: TaskStatus.TODO,
      project: { id: 'proj-1', workspaceId: 'ws-1' },
    });
    accessControl.assertProjectAccess.mockResolvedValue({ isManager: false });

    await expect(
      service.move(memberUser, 'task-2', {
        status: TaskStatus.IN_PROGRESS,
        position: 1000,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows a MEMBER to update status on their own assigned task', async () => {
    prisma.task.findUnique.mockResolvedValue({
      id: 'task-1',
      projectId: 'proj-1',
      code: 'CORE-1',
      title: 'Fix auth',
      assigneeId: memberUser.id,
      reporterId: managerUser.id,
      status: TaskStatus.TODO,
      completedAt: null,
      project: { id: 'proj-1', workspaceId: 'ws-1' },
    });
    accessControl.assertProjectAccess.mockResolvedValue({ isManager: false });
    prisma.task.update.mockResolvedValue({
      id: 'task-1',
      projectId: 'proj-1',
      code: 'CORE-1',
      title: 'Fix auth',
      assigneeId: memberUser.id,
      reporterId: managerUser.id,
      status: TaskStatus.DONE,
    });

    const result = await service.update(memberUser, 'task-1', {
      status: TaskStatus.DONE,
    });

    expect(result.status).toBe(TaskStatus.DONE);
    expect(activityLogs.log).toHaveBeenCalledTimes(1);
    expect(notificationsService.createAndEmit).toHaveBeenCalledTimes(1);
    expect(notificationsService.emitProjectEvent).toHaveBeenCalledWith(
      'proj-1',
      'task:updated',
      expect.any(Object),
    );
  });
});
