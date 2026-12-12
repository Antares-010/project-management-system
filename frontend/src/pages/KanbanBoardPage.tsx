import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  MessageSquare,
  Plus,
  Search,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { TaskModal } from '@/components/tasks/TaskModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { getSocket } from '@/lib/socket';
import { cn, formatDate, getInitials, isOverdue } from '@/lib/utils';
import { projectsApi, tasksApi } from '@/services/api';
import { useAuthStore } from '@/store/auth.store';
import { useToastStore } from '@/store/toast.store';
import type { Task, TaskPriority, TaskStatus } from '@/types/api';

const COLUMNS: { id: TaskStatus; title: string; dotColor: string }[] = [
  { id: 'TODO', title: 'To Do', dotColor: 'bg-slate-400' },
  { id: 'IN_PROGRESS', title: 'In Progress', dotColor: 'bg-teal-600' },
  { id: 'IN_REVIEW', title: 'In Review', dotColor: 'bg-amber-500' },
  { id: 'DONE', title: 'Done', dotColor: 'bg-emerald-600' },
];

const PRIORITY_BADGE: Record<TaskPriority, 'default' | 'teal' | 'amber' | 'rose'> =
  {
    LOW: 'default',
    MEDIUM: 'teal',
    HIGH: 'amber',
    URGENT: 'rose',
  };

function KanbanTaskCard({
  task,
  isOverlay = false,
}: {
  task: Task;
  isOverlay?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { task },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const overdue = isOverdue(task.deadline, task.status);

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      {...(isOverlay ? {} : attributes)}
      {...(isOverlay ? {} : listeners)}
      className={cn(
        'group rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:border-teal-300 hover:shadow-sm cursor-grab active:cursor-grabbing',
        isDragging && 'opacity-40',
        isOverlay && 'rotate-1 shadow-xl border-teal-500',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold text-slate-500">
          {task.code}
        </span>
        <Badge variant={PRIORITY_BADGE[task.priority]}>{task.priority}</Badge>
      </div>

      <Link
        to={`/tasks/${task.id}`}
        onPointerDown={(e) => e.stopPropagation()}
        className="block text-sm font-semibold text-slate-900 hover:text-teal-700"
      >
        {task.title}
      </Link>

      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-2.5">
          {task.deadline ? (
            <span
              className={cn(
                'inline-flex items-center gap-1',
                overdue ? 'font-semibold text-rose-600' : '',
              )}
            >
              <Calendar className="h-3 w-3" />
              {formatDate(task.deadline)}
            </span>
          ) : (
            <span className="text-slate-400">No deadline</span>
          )}
          {(task._count?.comments ?? 0) > 0 ? (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {task._count?.comments}
            </span>
          ) : null}
        </div>

        {task.assignee ? (
          <span
            title={task.assignee.fullName}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600/15 text-[10px] font-bold text-teal-800"
          >
            {getInitials(task.assignee.fullName)}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">Unassigned</span>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({
  column,
  tasks,
  canCreate,
  onQuickAdd,
}: {
  column: { id: TaskStatus; title: string; dotColor: string };
  tasks: Task[];
  canCreate: boolean;
  onQuickAdd: (status: TaskStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-[420px] flex-col rounded-xl border border-slate-200 bg-slate-100/75 p-3 transition-colors',
        isOver && 'border-teal-400 bg-teal-50/40',
      )}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={cn('h-2.5 w-2.5 rounded-full', column.dotColor)} />
          <h3 className="text-sm font-semibold text-slate-800">
            {column.title}
          </h3>
          <span className="rounded-full bg-white px-2 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums">
            {tasks.length}
          </span>
        </div>
        {canCreate ? (
          <button
            onClick={() => onQuickAdd(column.id)}
            className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer"
            title={`Add task to ${column.title}`}
          >
            <Plus className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2.5">
          {tasks.map((task) => (
            <KanbanTaskCard key={task.id} task={task} />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

export function KanbanBoardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeWorkspaceId = useAuthStore((s) => s.activeWorkspaceId);
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [selectedProjectId, setSelectedProjectId] = useState(
    searchParams.get('projectId') ?? '',
  );
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialStatus, setModalInitialStatus] =
    useState<TaskStatus>('TODO');

  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['projects', activeWorkspaceId ?? 'all'],
    queryFn: () =>
      projectsApi.list({ workspaceId: activeWorkspaceId ?? undefined }),
  });

  const activeProjectId = selectedProjectId || projects[0]?.id || '';

  useEffect(() => {
    if (activeProjectId && searchParams.get('projectId') !== activeProjectId) {
      setSearchParams({ projectId: activeProjectId }, { replace: true });
    }
  }, [activeProjectId, searchParams, setSearchParams]);

  // Subscribe to project Socket.IO room for live Kanban sync
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !activeProjectId) return;

    socket.emit('join_project', { projectId: activeProjectId });

    const invalidateBoard = () => {
      void queryClient.invalidateQueries({
        queryKey: ['tasks', 'kanban', activeProjectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    };

    socket.on('task:created', invalidateBoard);
    socket.on('task:updated', invalidateBoard);
    socket.on('task:moved', invalidateBoard);
    socket.on('task:deleted', invalidateBoard);

    return () => {
      socket.emit('leave_project', { projectId: activeProjectId });
      socket.off('task:created', invalidateBoard);
      socket.off('task:updated', invalidateBoard);
      socket.off('task:moved', invalidateBoard);
      socket.off('task:deleted', invalidateBoard);
    };
  }, [activeProjectId, queryClient]);

  const {
    data: tasksRes,
    isLoading: loadingTasks,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['tasks', 'kanban', activeProjectId, search, priorityFilter],
    queryFn: () =>
      tasksApi.list({
        projectId: activeProjectId,
        search: search || undefined,
        priority: (priorityFilter as TaskPriority) || undefined,
        limit: 200,
      }),
    enabled: Boolean(activeProjectId),
  });

  const moveMutation = useMutation({
    mutationFn: ({
      taskId,
      status,
      position,
    }: {
      taskId: string;
      status: TaskStatus;
      position: number;
    }) => tasksApi.move(taskId, { status, position }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['tasks', 'kanban', activeProjectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Cannot move task',
        description: getApiErrorMessage(err),
        variant: 'error',
      });
      void queryClient.invalidateQueries({
        queryKey: ['tasks', 'kanban', activeProjectId],
      });
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const tasks = useMemo(() => tasksRes?.items ?? [], [tasksRes?.items]);

  const tasksByColumn = useMemo(() => {
    const grouped: Record<TaskStatus, Task[]> = {
      TODO: [],
      IN_PROGRESS: [],
      IN_REVIEW: [],
      DONE: [],
    };
    for (const task of tasks) {
      grouped[task.status].push(task);
    }
    for (const col of COLUMNS) {
      grouped[col.id].sort((a, b) => a.position - b.position);
    }
    return grouped;
  }, [tasks]);

  const handleDragStart = (event: DragStartEvent) => {
    const found = tasks.find((t) => t.id === event.active.id);
    setActiveTask(found ?? null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;

    const draggedTask = tasks.find((t) => t.id === active.id);
    if (!draggedTask) return;

    const overId = String(over.id);
    const targetColumn = COLUMNS.find((c) => c.id === overId);
    const overTask = tasks.find((t) => t.id === overId);

    const nextStatus: TaskStatus = targetColumn
      ? targetColumn.id
      : overTask
        ? overTask.status
        : draggedTask.status;

    const columnTasks = tasksByColumn[nextStatus].filter(
      (t) => t.id !== draggedTask.id,
    );

    let nextPosition = 1000;
    if (overTask && overTask.id !== draggedTask.id) {
      const overIndex = columnTasks.findIndex((t) => t.id === overTask.id);
      const prev = columnTasks[overIndex - 1];
      const curr = columnTasks[overIndex];
      if (!prev) {
        nextPosition = curr.position / 2;
      } else {
        nextPosition = (prev.position + curr.position) / 2;
      }
    } else if (columnTasks.length > 0) {
      nextPosition = columnTasks[columnTasks.length - 1].position + 1000;
    }

    if (
      nextStatus === draggedTask.status &&
      Math.abs(nextPosition - draggedTask.position) < 0.001
    ) {
      return;
    }

    moveMutation.mutate({
      taskId: draggedTask.id,
      status: nextStatus,
      position: nextPosition,
    });
  };

  if (loadingProjects) return <LoadingState label="Loading projects..." />;

  if (projects.length === 0) {
    return (
      <EmptyState
        title="No projects available"
        description="Create or join a project before using the Kanban Board."
        action={
          <Button asChild>
            <Link to="/projects">Go to Projects</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Kanban Board
          </h1>
          <p className="text-sm text-slate-500">
            Drag and drop tasks across workflow stages. Changes sync in real time.
          </p>
        </div>

        {canManage ? (
          <Button
            onClick={() => {
              setModalInitialStatus('TODO');
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        ) : null}
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Select
          value={activeProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="sm:w-64"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.key} — {p.name}
            </option>
          ))}
        </Select>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks on board..."
            className="pl-9"
          />
        </div>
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

      {loadingTasks ? (
        <LoadingState label="Loading Kanban board..." />
      ) : isError ? (
        <ErrorState
          message={getApiErrorMessage(error)}
          onRetry={() => void refetch()}
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                tasks={tasksByColumn[col.id]}
                canCreate={canManage}
                onQuickAdd={(status) => {
                  setModalInitialStatus(status);
                  setModalOpen(true);
                }}
              />
            ))}
          </div>

          <DragOverlay>
            {activeTask ? <KanbanTaskCard task={activeTask} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <TaskModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        projectId={activeProjectId}
        initialStatus={modalInitialStatus}
      />
    </div>
  );
}
