import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Edit3,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { TaskModal } from '@/components/tasks/TaskModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, Textarea } from '@/components/ui/input';
import { ErrorState, LoadingState } from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { getSocket } from '@/lib/socket';
import { formatDateTime, isOverdue } from '@/lib/utils';
import { activityLogsApi, commentsApi, tasksApi } from '@/services/api';
import { useToastStore } from '@/store/toast.store';
import type { TaskStatus } from '@/types/api';

export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [commentText, setCommentText] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  const {
    data: task,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['task', id],
    queryFn: () => tasksApi.get(id!),
    enabled: Boolean(id),
  });

  const { data: logsRes } = useQuery({
    queryKey: ['activity-logs', 'task', id],
    queryFn: () => activityLogsApi.list({ taskId: id, limit: 15 }),
    enabled: Boolean(id),
  });

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !task?.projectId) return;
    socket.emit('join_project', { projectId: task.projectId });

    const refreshTask = () => {
      void queryClient.invalidateQueries({ queryKey: ['task', id] });
      void queryClient.invalidateQueries({ queryKey: ['activity-logs', 'task', id] });
    };

    socket.on('comment:created', refreshTask);
    socket.on('task:updated', refreshTask);
    socket.on('task:moved', refreshTask);

    return () => {
      socket.emit('leave_project', { projectId: task.projectId });
      socket.off('comment:created', refreshTask);
      socket.off('task:updated', refreshTask);
      socket.off('task:moved', refreshTask);
    };
  }, [task?.projectId, id, queryClient]);

  const statusMutation = useMutation({
    mutationFn: (status: TaskStatus) => tasksApi.update(id!, { status }),
    onSuccess: () => {
      pushToast({ title: 'Status updated', variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['task', id] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) =>
      pushToast({
        title: 'Failed to update status',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  const commentMutation = useMutation({
    mutationFn: () => commentsApi.create(id!, commentText),
    onSuccess: () => {
      setCommentText('');
      void queryClient.invalidateQueries({ queryKey: ['task', id] });
      void queryClient.invalidateQueries({ queryKey: ['activity-logs', 'task', id] });
    },
    onError: (err) =>
      pushToast({
        title: 'Unable to post comment',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => tasksApi.remove(id!),
    onSuccess: () => {
      pushToast({ title: 'Task deleted', variant: 'success' });
      navigate(task?.projectId ? `/projects/${task.projectId}` : '/projects');
    },
    onError: (err) =>
      pushToast({
        title: 'Cannot delete task',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  if (isLoading) return <LoadingState label="Loading task..." />;
  if (isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!task) return null;

  const overdue = isOverdue(task.deadline, task.status);
  const comments = task.comments ?? [];
  const logs = logsRes?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            to={task.project ? `/projects/${task.project.id}` : '/kanban'}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {task.project?.name ?? 'board'}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
              {task.code}
            </span>
            <h1 className="text-xl font-bold text-slate-900">{task.title}</h1>
          </div>
        </div>

        {task.canEditDetails ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Edit3 className="h-4 w-4" />
              Edit Task
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Description & Comments */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {task.description || 'No description provided for this task.'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Comments ({comments.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {comments.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No comments yet. Start the discussion below.
                </p>
              ) : (
                <div className="space-y-3">
                  {comments.map((comment) => (
                    <div
                      key={comment.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {comment.author.fullName}
                          </span>
                          <Badge variant="default">{comment.author.role}</Badge>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(comment.createdAt)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-sm text-slate-700">
                        {comment.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentText.trim()) return;
                  commentMutation.mutate();
                }}
                className="space-y-2 border-t border-slate-100 pt-4"
              >
                <Textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment or status update..."
                  required
                />
                <div className="flex justify-end">
                  <Button type="submit" disabled={commentMutation.isPending}>
                    <Send className="h-4 w-4" />
                    {commentMutation.isPending ? 'Posting...' : 'Post comment'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Details & Activity */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Task Properties</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Workflow Status
                </label>
                <Select
                  value={task.status}
                  disabled={!task.canUpdateStatus || statusMutation.isPending}
                  onChange={(e) =>
                    statusMutation.mutate(e.target.value as TaskStatus)
                  }
                >
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="IN_REVIEW">In Review</option>
                  <option value="DONE">Done</option>
                </Select>
                {!task.canUpdateStatus ? (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Only managers or the assigned member can change status.
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Priority
                </span>
                <Badge
                  variant={
                    task.priority === 'URGENT'
                      ? 'rose'
                      : task.priority === 'HIGH'
                        ? 'amber'
                        : 'teal'
                  }
                >
                  {task.priority}
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <User className="h-3.5 w-3.5" />
                  Assignee
                </span>
                <span className="font-medium text-slate-900">
                  {task.assignee?.fullName ?? 'Unassigned'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Reporter
                </span>
                <span className="text-slate-700">
                  {task.reporter?.fullName ?? '—'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Calendar className="h-3.5 w-3.5" />
                  Deadline
                </span>
                <span
                  className={
                    overdue ? 'font-semibold text-rose-600' : 'text-slate-700'
                  }
                >
                  {formatDateTime(task.deadline)}
                  {overdue ? ' (Overdue)' : ''}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Task History</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {logs.length === 0 ? (
                <p className="text-xs text-slate-500">No history logged.</p>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className="border-b border-slate-100 pb-2 text-xs last:border-0 last:pb-0"
                  >
                    <p className="text-slate-800">
                      <span className="font-semibold">{log.actor.fullName}</span>{' '}
                      {log.action.toLowerCase().replace('_', ' ')}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <TaskModal open={editOpen} onOpenChange={setEditOpen} task={task} />
    </div>
  );
}
