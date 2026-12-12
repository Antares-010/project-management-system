import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, FolderKanban, Plus, Trash2, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { formatDate } from '@/lib/utils';
import { workspacesApi } from '@/services/api';
import { useAuthStore } from '@/store/auth.store';
import { useToastStore } from '@/store/toast.store';

export function WorkspacesPage() {
  const user = useAuthStore((s) => s.user);
  const setActiveWorkspaceId = useAuthStore((s) => s.setActiveWorkspaceId);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const canCreate = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const { data: workspaces = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['workspaces'],
    queryFn: workspacesApi.list,
  });

  const createMutation = useMutation({
    mutationFn: () => workspacesApi.create({ name, description }),
    onSuccess: (created) => {
      pushToast({ title: 'Workspace created', variant: 'success' });
      setActiveWorkspaceId(created.id);
      setModalOpen(false);
      setName('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
    onError: (err) => setErrorMsg(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: workspacesApi.remove,
    onSuccess: () => {
      pushToast({ title: 'Workspace deleted', variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
    onError: (err) =>
      pushToast({
        title: 'Cannot delete workspace',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  if (isLoading) return <LoadingState label="Loading workspaces..." />;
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
            Workspaces
          </h1>
          <p className="text-sm text-slate-500">
            Organize teams, members, and projects across departments.
          </p>
        </div>
        {canCreate ? (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Workspace
          </Button>
        ) : null}
      </div>

      {workspaces.length === 0 ? (
        <EmptyState
          title="No workspaces available"
          description={
            canCreate
              ? 'Create your first workspace to organize projects and team members.'
              : 'Ask a Manager or Admin to invite you to a workspace.'
          }
          action={
            canCreate ? (
              <Button onClick={() => setModalOpen(true)}>Create workspace</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => (
            <Card key={ws.id} className="flex flex-col justify-between">
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle>{ws.name}</CardTitle>
                    <p className="font-mono text-[11px] text-slate-400">
                      /{ws.slug}
                    </p>
                  </div>
                </div>
                {canCreate ? (
                  <button
                    onClick={() => deleteMutation.mutate(ws.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    title="Delete empty workspace"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <p className="text-sm text-slate-600 line-clamp-2">
                  {ws.description || 'No description provided.'}
                </p>

                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {ws._count?.members ?? 0} members
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FolderKanban className="h-3.5 w-3.5" />
                      {ws._count?.projects ?? 0} projects
                    </span>
                    <span>Created {formatDate(ws.createdAt)}</span>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      asChild
                      onClick={() => setActiveWorkspaceId(ws.id)}
                    >
                      <Link to="/projects">View Projects</Link>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      asChild
                      onClick={() => setActiveWorkspaceId(ws.id)}
                    >
                      <Link to="/members">Members</Link>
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
            <DialogTitle>Create Workspace</DialogTitle>
            <DialogDescription>
              Set up a shared space for projects, tasks, and team members.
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
                Workspace name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Platform Engineering"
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
                placeholder="Goals and scope of this workspace..."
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
                {createMutation.isPending ? 'Creating...' : 'Create workspace'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
