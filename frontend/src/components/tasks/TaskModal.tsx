import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Select, Textarea } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/axios';
import { membersApi, projectsApi, tasksApi } from '@/services/api';
import { useToastStore } from '@/store/toast.store';
import type { Task, TaskPriority, TaskStatus } from '@/types/api';

interface TaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  initialStatus?: TaskStatus;
  task?: Task | null;
}

function TaskModalForm({
  onOpenChange,
  projectId: defaultProjectId,
  initialStatus = 'TODO',
  task,
}: Omit<TaskModalProps, 'open'>) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const isEditing = Boolean(task);

  const [projectId, setProjectId] = useState(
    task?.projectId ?? defaultProjectId ?? '',
  );
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [status, setStatus] = useState<TaskStatus>(
    task?.status ?? initialStatus,
  );
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? 'MEDIUM',
  );
  const [deadline, setDeadline] = useState(
    task?.deadline ? task.deadline.slice(0, 16) : '',
  );
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? '');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
    enabled: !isEditing,
  });

  const activeProjectId = projectId || projects[0]?.id || '';

  const { data: projectMembers = [] } = useQuery({
    queryKey: ['project-members', activeProjectId],
    queryFn: () => membersApi.listProjectMembers(activeProjectId),
    enabled: Boolean(activeProjectId),
  });

  const mutation = useMutation({
    mutationFn: async () => {
      if (isEditing && task) {
        return tasksApi.update(task.id, {
          title,
          description: description || null,
          status,
          priority,
          deadline: deadline ? new Date(deadline).toISOString() : null,
          assigneeId: assigneeId || null,
        });
      }
      return tasksApi.create({
        projectId: activeProjectId,
        title,
        description: description || undefined,
        status,
        priority,
        deadline: deadline ? new Date(deadline).toISOString() : undefined,
        assigneeId: assigneeId || undefined,
      });
    },
    onSuccess: () => {
      pushToast({
        title: isEditing ? 'Task updated' : 'Task created',
        variant: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (task) {
        void queryClient.invalidateQueries({ queryKey: ['task', task.id] });
      }
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMsg(getApiErrorMessage(err));
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErrorMsg('');
        mutation.mutate();
      }}
      className="space-y-4"
    >
      {!isEditing && !defaultProjectId ? (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Project
          </label>
          <Select
            value={activeProjectId}
            onChange={(e) => setProjectId(e.target.value)}
            required
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} — {p.name}
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-700">
          Title
        </label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Implement role guard on project endpoints"
          required
          minLength={2}
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-700">
          Description
        </label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Acceptance criteria, technical notes, or links..."
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Status
          </label>
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
          >
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="IN_REVIEW">In Review</option>
            <option value="DONE">Done</option>
          </Select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Priority
          </label>
          <Select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
          >
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Assignee
          </label>
          <Select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
          >
            <option value="">Unassigned</option>
            {projectMembers.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.fullName} ({m.role})
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Deadline
          </label>
          <Input
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>
      </div>

      {errorMsg ? (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {errorMsg}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending
            ? 'Saving...'
            : isEditing
              ? 'Save changes'
              : 'Create task'}
        </Button>
      </div>
    </form>
  );
}

export function TaskModal({
  open,
  onOpenChange,
  projectId,
  initialStatus = 'TODO',
  task,
}: TaskModalProps) {
  const isEditing = Boolean(task);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEditing ? `Edit Task ${task?.code}` : 'Create New Task'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update task details, assignee, priority, or deadline.'
              : 'Assign work to a project member with a priority and deadline.'}
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <TaskModalForm
            key={`${task?.id ?? 'new'}-${projectId ?? ''}-${initialStatus}`}
            onOpenChange={onOpenChange}
            projectId={projectId}
            initialStatus={initialStatus}
            task={task}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
