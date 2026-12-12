import {
  ActivityAction,
  NotificationType,
  PrismaClient,
  ProjectRole,
  ProjectStatus,
  SystemRole,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Project Management System database...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@pms.dev' },
    update: {},
    create: {
      email: 'admin@pms.dev',
      passwordHash,
      fullName: 'Nguyen Minh Admin',
      role: SystemRole.ADMIN,
      isActive: true,
      preference: {
        create: {
          realtimeNotifications: true,
          deadlineReminders: true,
          timezone: 'Asia/Ho_Chi_Minh',
        },
      },
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@pms.dev' },
    update: {},
    create: {
      email: 'manager@pms.dev',
      passwordHash,
      fullName: 'Tran Thu Ha',
      role: SystemRole.MANAGER,
      isActive: true,
      preference: {
        create: {
          realtimeNotifications: true,
          deadlineReminders: true,
          timezone: 'Asia/Ho_Chi_Minh',
        },
      },
    },
  });

  const memberOne = await prisma.user.upsert({
    where: { email: 'member@pms.dev' },
    update: {},
    create: {
      email: 'member@pms.dev',
      passwordHash,
      fullName: 'Le Hoang Nam',
      role: SystemRole.MEMBER,
      isActive: true,
      preference: {
        create: {
          realtimeNotifications: true,
          deadlineReminders: true,
          timezone: 'Asia/Ho_Chi_Minh',
        },
      },
    },
  });

  const memberTwo = await prisma.user.upsert({
    where: { email: 'linh.pham@pms.dev' },
    update: {},
    create: {
      email: 'linh.pham@pms.dev',
      passwordHash,
      fullName: 'Pham Khanh Linh',
      role: SystemRole.MEMBER,
      isActive: true,
      preference: {
        create: {
          realtimeNotifications: true,
          deadlineReminders: true,
          timezone: 'Asia/Ho_Chi_Minh',
        },
      },
    },
  });

  const workspace = await prisma.workspace.upsert({
    where: { slug: 'core-engineering' },
    update: {},
    create: {
      name: 'Core Engineering',
      slug: 'core-engineering',
      description: 'Primary product engineering workspace for platform & web delivery.',
      ownerId: manager.id,
      members: {
        create: [
          { userId: admin.id, role: SystemRole.ADMIN },
          { userId: manager.id, role: SystemRole.MANAGER },
          { userId: memberOne.id, role: SystemRole.MEMBER },
          { userId: memberTwo.id, role: SystemRole.MEMBER },
        ],
      },
    },
  });

  const existingProject = await prisma.project.findUnique({
    where: {
      workspaceId_key: {
        workspaceId: workspace.id,
        key: 'CORE',
      },
    },
  });

  if (!existingProject) {
    const now = new Date();
    const inTwoDays = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const inTwelveHours = new Date(now.getTime() + 12 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const coreProject = await prisma.project.create({
      data: {
        workspaceId: workspace.id,
        name: 'Cloud Platform v2',
        key: 'CORE',
        description: 'Next-generation multi-tenant API gateway, auth, and analytics portal.',
        status: ProjectStatus.ACTIVE,
        startDate: twoDaysAgo,
        endDate: nextWeek,
        createdById: manager.id,
        members: {
          create: [
            { userId: manager.id, role: ProjectRole.MANAGER },
            { userId: memberOne.id, role: ProjectRole.MEMBER },
            { userId: memberTwo.id, role: ProjectRole.MEMBER },
          ],
        },
      },
    });

    const mobileProject = await prisma.project.create({
      data: {
        workspaceId: workspace.id,
        name: 'Mobile Companion App',
        key: 'MOB',
        description: 'iOS & Android push notification and task triage client.',
        status: ProjectStatus.PLANNING,
        startDate: now,
        endDate: nextWeek,
        createdById: manager.id,
        members: {
          create: [
            { userId: manager.id, role: ProjectRole.MANAGER },
            { userId: memberTwo.id, role: ProjectRole.MEMBER },
          ],
        },
      },
    });

    const task1 = await prisma.task.create({
      data: {
        projectId: coreProject.id,
        taskNumber: 1,
        code: 'CORE-1',
        title: 'Design PostgreSQL RBAC schema & migrations',
        description: 'Define users, workspaces, projects, tasks, notifications, and activity logs.',
        status: TaskStatus.DONE,
        priority: TaskPriority.HIGH,
        position: 1000,
        deadline: twoDaysAgo,
        completedAt: twoDaysAgo,
        assigneeId: memberOne.id,
        reporterId: manager.id,
      },
    });

    const task2 = await prisma.task.create({
      data: {
        projectId: coreProject.id,
        taskNumber: 2,
        code: 'CORE-2',
        title: 'Implement JWT Refresh Token rotation',
        description: 'Hash refresh tokens in PostgreSQL and revoke rotated tokens on reuse.',
        status: TaskStatus.IN_REVIEW,
        priority: TaskPriority.URGENT,
        position: 1000,
        deadline: inTwelveHours,
        assigneeId: memberOne.id,
        reporterId: manager.id,
      },
    });

    const task3 = await prisma.task.create({
      data: {
        projectId: coreProject.id,
        taskNumber: 3,
        code: 'CORE-3',
        title: 'Build Drag & Drop Kanban Board with @dnd-kit',
        description: 'Persist column status and float position smoothly across reloads.',
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.HIGH,
        position: 1000,
        deadline: inTwoDays,
        assigneeId: memberTwo.id,
        reporterId: manager.id,
      },
    });

    const task4 = await prisma.task.create({
      data: {
        projectId: coreProject.id,
        taskNumber: 4,
        code: 'CORE-4',
        title: 'Fix overdue notification cron edge case',
        description: 'Ensure timezone-aware reminders fire only once per task.',
        status: TaskStatus.TODO,
        priority: TaskPriority.MEDIUM,
        position: 1000,
        deadline: twoDaysAgo, // Intentionally overdue for dashboard demo
        assigneeId: memberOne.id,
        reporterId: manager.id,
      },
    });

    await prisma.task.create({
      data: {
        projectId: mobileProject.id,
        taskNumber: 1,
        code: 'MOB-1',
        title: 'Setup Socket.IO mobile push bridge',
        description: 'Subscribe to user room events for instant assignment alerts.',
        status: TaskStatus.TODO,
        priority: TaskPriority.MEDIUM,
        position: 1000,
        deadline: nextWeek,
        assigneeId: memberTwo.id,
        reporterId: manager.id,
      },
    });

    await prisma.taskComment.createMany({
      data: [
        {
          taskId: task2.id,
          authorId: manager.id,
          content: 'Please include unit tests for expired and revoked refresh tokens.',
        },
        {
          taskId: task2.id,
          authorId: memberOne.id,
          content: 'Added token hash comparison and revocation tests in auth.service.spec.ts.',
        },
      ],
    });

    await prisma.notification.createMany({
      data: [
        {
          recipientId: memberOne.id,
          actorId: manager.id,
          type: NotificationType.TASK_ASSIGNED,
          title: 'New task assigned: CORE-2',
          message: 'Tran Thu Ha assigned "Implement JWT Refresh Token rotation" to you.',
          entityType: 'TASK',
          entityId: task2.id,
          projectId: coreProject.id,
        },
        {
          recipientId: memberTwo.id,
          actorId: manager.id,
          type: NotificationType.TASK_ASSIGNED,
          title: 'New task assigned: CORE-3',
          message: 'Tran Thu Ha assigned "Build Drag & Drop Kanban Board with @dnd-kit" to you.',
          entityType: 'TASK',
          entityId: task3.id,
          projectId: coreProject.id,
        },
      ],
    });

    await prisma.activityLog.createMany({
      data: [
        {
          workspaceId: workspace.id,
          projectId: coreProject.id,
          actorId: manager.id,
          action: ActivityAction.CREATED,
          entityType: 'PROJECT',
          entityId: coreProject.id,
          metadata: { key: 'CORE', name: 'Cloud Platform v2' },
        },
        {
          workspaceId: workspace.id,
          projectId: coreProject.id,
          taskId: task1.id,
          actorId: memberOne.id,
          action: ActivityAction.STATUS_CHANGED,
          entityType: 'TASK',
          entityId: task1.id,
          metadata: { from: 'IN_REVIEW', to: 'DONE', code: 'CORE-1' },
        },
        {
          workspaceId: workspace.id,
          projectId: coreProject.id,
          taskId: task4.id,
          actorId: manager.id,
          action: ActivityAction.ASSIGNED,
          entityType: 'TASK',
          entityId: task4.id,
          metadata: { code: 'CORE-4', assignee: memberOne.email },
        },
      ],
    });
  }

  console.log('Seed completed! Demo accounts (password: Password123!):');
  console.log('- Admin:   admin@pms.dev');
  console.log('- Manager: manager@pms.dev');
  console.log('- Member:  member@pms.dev');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
