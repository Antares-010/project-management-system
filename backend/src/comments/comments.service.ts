import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityAction, NotificationType, SystemRole } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateCommentDto, UpdateCommentDto } from './dto/comment.dto';

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
    private readonly notificationsService: NotificationsService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async listByTask(user: AuthenticatedUser, taskId: string) {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Task not found');

    await this.accessControl.assertProjectAccess(user, task.projectId);

    return this.prisma.taskComment.findMany({
      where: { taskId },
      include: {
        author: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(
    user: AuthenticatedUser,
    taskId: string,
    dto: CreateCommentDto,
  ) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { project: true },
    });
    if (!task) throw new NotFoundException('Task not found');

    await this.accessControl.assertProjectAccess(user, task.projectId);

    const comment = await this.prisma.taskComment.create({
      data: {
        taskId,
        authorId: user.id,
        content: dto.content.trim(),
      },
      include: {
        author: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
    });

    await this.activityLogs.log({
      workspaceId: task.project.workspaceId,
      projectId: task.projectId,
      taskId: task.id,
      actorId: user.id,
      action: ActivityAction.COMMENTED,
      entityType: 'COMMENT',
      entityId: comment.id,
      metadata: { taskCode: task.code },
    });

    const recipients = new Set<string>();
    if (task.assigneeId && task.assigneeId !== user.id) {
      recipients.add(task.assigneeId);
    }
    if (task.reporterId && task.reporterId !== user.id) {
      recipients.add(task.reporterId);
    }

    for (const recipientId of recipients) {
      await this.notificationsService.createAndEmit({
        recipientId,
        actorId: user.id,
        type: NotificationType.COMMENT_ADDED,
        title: `New comment on ${task.code}`,
        message: `${user.fullName} commented on "${task.title}": ${comment.content.slice(0, 80)}`,
        entityType: 'TASK',
        entityId: task.id,
        projectId: task.projectId,
      });
    }

    this.notificationsService.emitProjectEvent(
      task.projectId,
      'comment:created',
      { taskId: task.id, comment },
    );

    return comment;
  }

  async update(
    user: AuthenticatedUser,
    commentId: string,
    dto: UpdateCommentDto,
  ) {
    const existing = await this.prisma.taskComment.findUnique({
      where: { id: commentId },
      include: { task: true },
    });
    if (!existing) throw new NotFoundException('Comment not found');

    const { isManager } = await this.accessControl.assertProjectAccess(
      user,
      existing.task.projectId,
    );

    if (
      existing.authorId !== user.id &&
      !isManager &&
      user.role !== SystemRole.ADMIN
    ) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    return this.prisma.taskComment.update({
      where: { id: commentId },
      data: { content: dto.content.trim() },
      include: {
        author: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
    });
  }

  async remove(user: AuthenticatedUser, commentId: string) {
    const existing = await this.prisma.taskComment.findUnique({
      where: { id: commentId },
      include: { task: true },
    });
    if (!existing) throw new NotFoundException('Comment not found');

    const { isManager } = await this.accessControl.assertProjectAccess(
      user,
      existing.task.projectId,
    );

    if (
      existing.authorId !== user.id &&
      !isManager &&
      user.role !== SystemRole.ADMIN
    ) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.prisma.taskComment.delete({ where: { id: commentId } });
    return { deleted: true, id: commentId };
  }
}
