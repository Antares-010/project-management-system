import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationType, TaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

@Injectable()
export class DeadlineReminderService {
  private readonly logger = new Logger(DeadlineReminderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkApproachingDeadlines(): Promise<number> {
    const now = new Date();
    const next24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const tasks = await this.prisma.task.findMany({
      where: {
        status: { not: TaskStatus.DONE },
        deadline: {
          gte: now,
          lte: next24Hours,
        },
        deadlineNotifiedAt: null,
        assigneeId: { not: null },
      },
      include: {
        assignee: {
          include: { preference: true },
        },
        project: {
          select: { id: true, name: true },
        },
      },
    });

    let notifiedCount = 0;
    for (const task of tasks) {
      if (!task.assigneeId) continue;

      const wantsReminders =
        !task.assignee?.preference || task.assignee.preference.deadlineReminders;

      if (wantsReminders) {
        await this.notificationsService.createAndEmit({
          recipientId: task.assigneeId,
          actorId: null,
          type: NotificationType.DEADLINE_APPROACHING,
          title: `Deadline approaching: ${task.code}`,
          message: `Task "${task.title}" in ${task.project.name} is due within 24 hours.`,
          entityType: 'TASK',
          entityId: task.id,
          projectId: task.projectId,
        });
        notifiedCount += 1;
      }

      await this.prisma.task.update({
        where: { id: task.id },
        data: { deadlineNotifiedAt: now },
      });
    }

    if (notifiedCount > 0) {
      this.logger.log(`Dispatched ${notifiedCount} approaching-deadline reminders`);
    }
    return notifiedCount;
  }
}
