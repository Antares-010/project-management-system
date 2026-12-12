import { Injectable } from '@nestjs/common';
import { Prisma, SystemRole, TaskPriority, TaskStatus } from '@prisma/client';
import { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
  ) {}

  async getStats(user: AuthenticatedUser, workspaceId?: string) {
    if (workspaceId) {
      await this.accessControl.assertWorkspaceAccess(user, workspaceId);
    }

    const projectWhere: Prisma.ProjectWhereInput = {
      ...(workspaceId ? { workspaceId } : {}),
      ...(user.role === SystemRole.ADMIN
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
          }),
    };

    const projects = await this.prisma.project.findMany({
      where: projectWhere,
      select: {
        id: true,
        name: true,
        key: true,
        status: true,
        workspace: { select: { id: true, name: true } },
        tasks: {
          select: {
            id: true,
            status: true,
            priority: true,
            deadline: true,
            assigneeId: true,
            assignee: {
              select: { id: true, fullName: true, email: true, avatarUrl: true },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const now = new Date();
    const allTasks = projects.flatMap((p) => p.tasks);
    const totalProjects = projects.length;
    const totalTasks = allTasks.length;
    const completedTasks = allTasks.filter(
      (t) => t.status === TaskStatus.DONE,
    ).length;
    const inProgressTasks = allTasks.filter(
      (t) => t.status === TaskStatus.IN_PROGRESS,
    ).length;
    const inReviewTasks = allTasks.filter(
      (t) => t.status === TaskStatus.IN_REVIEW,
    ).length;
    const todoTasks = allTasks.filter(
      (t) => t.status === TaskStatus.TODO,
    ).length;
    const overdueTasks = allTasks.filter(
      (t) => t.status !== TaskStatus.DONE && t.deadline && t.deadline < now,
    ).length;
    const completionRate =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const statusDistribution = [
      { status: 'TODO', label: 'To Do', count: todoTasks },
      { status: 'IN_PROGRESS', label: 'In Progress', count: inProgressTasks },
      { status: 'IN_REVIEW', label: 'In Review', count: inReviewTasks },
      { status: 'DONE', label: 'Done', count: completedTasks },
    ];

    const priorityOrder: TaskPriority[] = [
      TaskPriority.LOW,
      TaskPriority.MEDIUM,
      TaskPriority.HIGH,
      TaskPriority.URGENT,
    ];
    const priorityDistribution = priorityOrder.map((priority) => ({
      priority,
      count: allTasks.filter((t) => t.priority === priority).length,
    }));

    const workloadMap = new Map<
      string,
      {
        userId: string;
        fullName: string;
        email: string;
        total: number;
        completed: number;
        inProgress: number;
        overdue: number;
      }
    >();

    for (const task of allTasks) {
      if (!task.assignee) continue;
      const existing = workloadMap.get(task.assignee.id) ?? {
        userId: task.assignee.id,
        fullName: task.assignee.fullName,
        email: task.assignee.email,
        total: 0,
        completed: 0,
        inProgress: 0,
        overdue: 0,
      };
      existing.total += 1;
      if (task.status === TaskStatus.DONE) existing.completed += 1;
      if (
        task.status === TaskStatus.IN_PROGRESS ||
        task.status === TaskStatus.IN_REVIEW
      ) {
        existing.inProgress += 1;
      }
      if (task.status !== TaskStatus.DONE && task.deadline && task.deadline < now) {
        existing.overdue += 1;
      }
      workloadMap.set(task.assignee.id, existing);
    }

    const projectProgress = projects.map((project) => {
      const pTotal = project.tasks.length;
      const pDone = project.tasks.filter(
        (t) => t.status === TaskStatus.DONE,
      ).length;
      const pOverdue = project.tasks.filter(
        (t) => t.status !== TaskStatus.DONE && t.deadline && t.deadline < now,
      ).length;
      return {
        projectId: project.id,
        key: project.key,
        name: project.name,
        status: project.status,
        workspaceName: project.workspace.name,
        totalTasks: pTotal,
        completedTasks: pDone,
        overdueTasks: pOverdue,
        completionRate: pTotal > 0 ? Math.round((pDone / pTotal) * 100) : 0,
      };
    });

    const recentActivity = await this.prisma.activityLog.findMany({
      where:
        user.role === SystemRole.ADMIN && !workspaceId
          ? {}
          : {
              projectId: { in: projects.map((p) => p.id) },
            },
      include: {
        actor: {
          select: { id: true, fullName: true, email: true, avatarUrl: true },
        },
        project: { select: { id: true, key: true, name: true } },
        task: { select: { id: true, code: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    return {
      summary: {
        totalProjects,
        totalTasks,
        completedTasks,
        inProgressTasks,
        inReviewTasks,
        todoTasks,
        overdueTasks,
        completionRate,
      },
      statusDistribution,
      priorityDistribution,
      workloadByMember: Array.from(workloadMap.values()).sort(
        (a, b) => b.total - a.total,
      ),
      projectProgress,
      recentActivity,
    };
  }

  async getAdminSystemStats() {
    const [
      totalUsers,
      activeUsers,
      totalWorkspaces,
      totalProjects,
      totalTasks,
      usersByRole,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.workspace.count(),
      this.prisma.project.count(),
      this.prisma.task.count(),
      this.prisma.user.groupBy({
        by: ['role'],
        _count: { role: true },
      }),
    ]);

    return {
      totalUsers,
      activeUsers,
      totalWorkspaces,
      totalProjects,
      totalTasks,
      usersByRole: usersByRole.map((row) => ({
        role: row.role,
        count: row._count.role,
      })),
    };
  }
}
