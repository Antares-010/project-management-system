import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Plus, Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Select, Textarea } from '@/components/ui/input';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { projectsApi, workspacesApi } from '@/services/api';
import { useAuthStore } from '@/store/auth.store';
import { useToastStore } from '@/store/toast.store';
import type { ProjectStatus } from '@/types/api';

const STATUS_BADGE: Record<
  ProjectStatus,
  'teal' | 'amber' | 'emerald' | 'rose' | 'default'
> = {
  PLANNING: 'default',
  ACTIVE: 'teal',
  ON_HOLD: 'amber',
  COMPLETED: 'emerald',
  ARCHIVED: 'default',
};

export function ProjectsPage() {
  const user = useAuthStore((s) => s.user);
  const activeWorkspaceId = useAuthStore((s) => s.activeWorkspaceId);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);

  const [workspaceId, setWorkspaceId] = useState(activeWorkspaceId ?? '');
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [errorMsg, setErrorMsg] = useState('');

  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: workspacesApi.list,
  });

  const { data: projects = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['projects', activeWorkspaceId ?? 'all', statusFilter, search],
    queryFn: () =>
      projectsApi.list({
        workspaceId: activeWorkspaceId ?? undefined,
        status: (statusFilter as ProjectStatus) || undefined,
        search: search || undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      projectsApi.create({
        workspaceId: workspaceId || activeWorkspaceId || workspaces[0]?.id || '',
        name,
        key: key.toUpperCase(),
        description,
        status,
      }),
    onSuccess: () => {
      pushToast({ title: 'Project created', variant: 'success' });
      setModalOpen(false);
      setName('');
      setKey('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setErrorMsg(getApiErrorMessage(err)),
  });

  if (isLoading) return <LoadingState label="Loading projects..." />;
  if (isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Projects
          </h1>
          <p className="text-sm text-slate-500">
            Track milestones, assign project teams, and open Kanban boards.
          </p>
        </div>
        {canManage ? (
          <Button
            onClick={() => {
              setWorkspaceId(activeWorkspaceId ?? workspaces[0]?.id ?? '');
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or key..."
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-48"
        >
          <option value="">All statuses</option>
          <option value="PLANNING">Planning</option>
          <option value="ACTIVE">Active</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="COMPLETED">Completed</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="No matching projects"
          description="Adjust your search filters or create a new project in the active workspace."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((proj) => (
            <Card key={proj.id} className="flex flex-col justify-between">
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {proj.key}
                    </span>
                    <Badge variant={STATUS_BADGE[proj.status]}>
                      {proj.status}
                    </Badge>
                  </div>
                  <CardTitle className="pt-1 text-base">{proj.name}</CardTitle>
                </div>
                <FolderKanban className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <p className="text-sm text-slate-600 line-clamp-2">
                  {proj.description || 'No description provided.'}
                </p>

                <div className="space-y-3">
                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-500">Progress</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {proj.stats?.completedTasks ?? 0}/
                        {proj.stats?.totalTasks ?? 0} ({proj.stats?.completionRate ?? 0}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-600"
                        style={{ width: `${proj.stats?.completionRate ?? 0}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {proj._count?.members ?? 0} members
                    </span>
                    <span>{proj.workspace?.name}</span>
                  </div>

                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1" asChild>
                      <Link to={`/projects/${proj.id}`}>Details</Link>
                    </Button>
                    <Button size="sm" className="flex-1" asChild>
                      <Link to={`/kanban?projectId=${proj.id}`}>Kanban</Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Project</DialogTitle>
            <DialogDescription>
              Projects organize tasks, members, and Kanban workflows.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setErrorMsg('');
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Workspace
              </label>
              <Select
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                required
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Project name
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Billing Engine"
                  required
                  minLength={2}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Key
                </label>
                <Input
                  value={key}
                  onChange={(e) => setKey(e.target.value.toUpperCase())}
                  placeholder="BILL"
                  maxLength={10}
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Status
              </label>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              >
                <option value="PLANNING">Planning</option>
                <option value="ACTIVE">Active</option>
                <option value="ON_HOLD">On Hold</option>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Description
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Project objectives and deliverables..."
              />
            </div>
            {errorMsg ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {errorMsg}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create project'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
