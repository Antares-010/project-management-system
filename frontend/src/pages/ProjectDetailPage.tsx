import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  KanbanSquare,
  Plus,
  Search,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { TaskModal } from '@/components/tasks/TaskModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { formatDate, formatDateTime, isOverdue } from '@/lib/utils';
import { activityLogsApi, projectsApi, tasksApi } from '@/services/api';
import type { TaskPriority, TaskStatus } from '@/types/api';

const PRIORITY_BADGE: Record<TaskPriority, 'default' | 'teal' | 'amber' | 'rose'> =
  {
    LOW: 'default',
    MEDIUM: 'teal',
    HIGH: 'amber',
    URGENT: 'rose',
  };

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [taskModalOpen, setTaskModalOpen] = useState(false);

  const {
    data: project,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsApi.get(id!),
    enabled: Boolean(id),
  });

  const { data: tasksRes } = useQuery({
    queryKey: ['tasks', 'project', id, search, statusFilter, priorityFilter],
    queryFn: () =>
      tasksApi.list({
        projectId: id,
        search: search || undefined,
        status: (statusFilter as TaskStatus) || undefined,
        priority: (priorityFilter as TaskPriority) || undefined,
      }),
    enabled: Boolean(id),
  });

  const { data: logsRes } = useQuery({
    queryKey: ['activity-logs', 'project', id],
    queryFn: () => activityLogsApi.list({ projectId: id, limit: 15 }),
    enabled: Boolean(id),
  });

  if (isLoading) return <LoadingState label="Loading project details..." />;
  if (isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!project) return null;

  const tasks = tasksRes?.items ?? [];
  const logs = logsRes?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to projects
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
              {project.key}
            </span>
            <h1 className="text-xl font-bold text-slate-900">{project.name}</h1>
            <Badge variant="teal">{project.status}</Badge>
          </div>
          <p className="text-sm text-slate-500">
            {project.description || 'No project description.'}
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to={`/kanban?projectId=${project.id}`}>
              <KanbanSquare className="h-4 w-4" />
              Kanban Board
            </Link>
          </Button>
          {project.canManage ? (
            <Button onClick={() => setTaskModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Task
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tasks by code, title, description..."
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="">All statuses</option>
          <option value="TODO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="DONE">Done</option>
        </Select>
        <Select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="">All priorities</option>
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="URGENT">Urgent</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Tasks List */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Tasks ({tasks.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <EmptyState
                title="No tasks found"
                description="No tasks match your current filters in this project."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {tasks.map((task) => {
                  const overdue = isOverdue(task.deadline, task.status);
                  return (
                    <Link
                      key={task.id}
                      to={`/tasks/${task.id}`}
                      className="flex flex-col justify-between gap-2 py-3 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-500">
                            {task.code}
                          </span>
                          <span className="truncate text-sm font-medium text-slate-900">
                            {task.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>
                            Assignee: {task.assignee?.fullName ?? 'Unassigned'}
                          </span>
                          <span>·</span>
                          <span className={overdue ? 'font-semibold text-rose-600' : ''}>
                            Due: {formatDate(task.deadline)}
                            {overdue ? ' (Overdue)' : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={PRIORITY_BADGE[task.priority]}>
                          {task.priority}
                        </Badge>
                        <Badge variant="default">{task.status}</Badge>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Members & Activity */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Team Members ({project.members?.length ?? 0})</CardTitle>
              <Link
                to="/members"
                className="text-xs font-medium text-teal-600 hover:underline"
              >
                Manage
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {(project.members ?? []).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {m.user.fullName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {m.user.email}
                    </p>
                  </div>
                  <Badge variant={m.role === 'MANAGER' ? 'teal' : 'default'}>
                    {m.role}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity Log</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {logs.length === 0 ? (
                <p className="text-sm text-slate-500">No activity recorded yet.</p>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className="border-b border-slate-100 pb-2 text-xs last:border-0 last:pb-0"
                  >
                    <p className="text-slate-800">
                      <span className="font-semibold">{log.actor.fullName}</span>{' '}
                      {log.action.toLowerCase().replace('_', ' ')}{' '}
                      <span className="font-medium">{log.entityType}</span>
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

      <TaskModal
        open={taskModalOpen}
        onOpenChange={setTaskModalOpen}
        projectId={project.id}
      />
    </div>
  );
}
