import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, UserPlus } from 'lucide-react';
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
import { formatDate } from '@/lib/utils';
import { membersApi, projectsApi, workspacesApi } from '@/services/api';
import { useAuthStore } from '@/store/auth.store';
import { useToastStore } from '@/store/toast.store';
import type { ProjectRole, SystemRole } from '@/types/api';

export function MembersPage() {
  const user = useAuthStore((s) => s.user);
  const activeWorkspaceId = useAuthStore((s) => s.activeWorkspaceId);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [scope, setScope] = useState<'workspace' | 'project'>('workspace');
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'MANAGER' | 'MEMBER'>('MEMBER');

  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const { data: workspaces = [], isLoading: loadingWorkspaces } = useQuery({
    queryKey: ['workspaces'],
    queryFn: workspacesApi.list,
  });

  const effectiveWorkspaceId =
    selectedWorkspaceId || activeWorkspaceId || workspaces[0]?.id || '';

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', effectiveWorkspaceId || 'all'],
    queryFn: () =>
      projectsApi.list({
        workspaceId: effectiveWorkspaceId || undefined,
      }),
  });

  const effectiveProjectId = selectedProjectId || projects[0]?.id || '';

  const {
    data: workspaceMembers = [],
    isLoading: loadingWsMembers,
    isError: wsError,
    error: wsErrObj,
    refetch: refetchWs,
  } = useQuery({
    queryKey: ['workspace-members', effectiveWorkspaceId],
    queryFn: () => membersApi.listWorkspaceMembers(effectiveWorkspaceId),
    enabled: scope === 'workspace' && Boolean(effectiveWorkspaceId),
  });

  const {
    data: projectMembers = [],
    isLoading: loadingProjMembers,
    isError: projError,
    error: projErrObj,
    refetch: refetchProj,
  } = useQuery({
    queryKey: ['project-members', effectiveProjectId],
    queryFn: () => membersApi.listProjectMembers(effectiveProjectId),
    enabled: scope === 'project' && Boolean(effectiveProjectId),
  });

  const inviteMutation = useMutation({
    mutationFn: async () => {
      if (scope === 'workspace') {
        return membersApi.addWorkspaceMember(effectiveWorkspaceId, {
          email: inviteEmail,
          role: inviteRole as SystemRole,
        });
      }
      return membersApi.addProjectMember(effectiveProjectId, {
        email: inviteEmail,
        role: inviteRole as ProjectRole,
      });
    },
    onSuccess: () => {
      pushToast({ title: 'Member added successfully', variant: 'success' });
      setInviteEmail('');
      void queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
      void queryClient.invalidateQueries({ queryKey: ['project-members'] });
    },
    onError: (err) =>
      pushToast({
        title: 'Unable to add member',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({
      targetUserId,
      role,
    }: {
      targetUserId: string;
      role: string;
    }): Promise<unknown> =>
      scope === 'workspace'
        ? membersApi.updateWorkspaceMemberRole(
            effectiveWorkspaceId,
            targetUserId,
            role as SystemRole,
          )
        : membersApi.updateProjectMemberRole(
            effectiveProjectId,
            targetUserId,
            role as ProjectRole,
          ),
    onSuccess: () => {
      pushToast({ title: 'Member role updated', variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
      void queryClient.invalidateQueries({ queryKey: ['project-members'] });
    },
    onError: (err) =>
      pushToast({
        title: 'Cannot update role',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  const removeMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      scope === 'workspace'
        ? membersApi.removeWorkspaceMember(effectiveWorkspaceId, targetUserId)
        : membersApi.removeProjectMember(effectiveProjectId, targetUserId),
    onSuccess: () => {
      pushToast({ title: 'Member removed', variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
      void queryClient.invalidateQueries({ queryKey: ['project-members'] });
    },
    onError: (err) =>
      pushToast({
        title: 'Cannot remove member',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  const isLoading =
    loadingWorkspaces ||
    (scope === 'workspace' ? loadingWsMembers : loadingProjMembers);
  const isError = scope === 'workspace' ? wsError : projError;
  const errObj = scope === 'workspace' ? wsErrObj : projErrObj;
  const activeMembers =
    scope === 'workspace' ? workspaceMembers : projectMembers;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Members Management
          </h1>
          <p className="text-sm text-slate-500">
            Manage workspace and project memberships and role assignments.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            variant={scope === 'workspace' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setScope('workspace')}
          >
            Workspace Members
          </Button>
          <Button
            variant={scope === 'project' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setScope('project')}
          >
            Project Members
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {scope === 'workspace' ? 'Select Workspace' : 'Select Project'}
            </label>
            {scope === 'workspace' ? (
              <Select
                value={effectiveWorkspaceId}
                onChange={(e) => setSelectedWorkspaceId(e.target.value)}
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Select
                value={effectiveProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {canManage ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                inviteMutation.mutate();
              }}
              className="flex flex-col gap-2 sm:flex-row sm:items-end lg:col-span-8"
            >
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Add user by email
                </label>
                <Input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@pms.dev"
                  required
                />
              </div>
              <div className="sm:w-36">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Role
                </label>
                <Select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as 'MANAGER' | 'MEMBER')
                  }
                >
                  <option value="MEMBER">MEMBER</option>
                  <option value="MANAGER">MANAGER</option>
                </Select>
              </div>
              <Button type="submit" disabled={inviteMutation.isPending}>
                <UserPlus className="h-4 w-4" />
                Add Member
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading members..." />
      ) : isError ? (
        <ErrorState
          message={getApiErrorMessage(errObj)}
          onRetry={() =>
            void (scope === 'workspace' ? refetchWs() : refetchProj())
          }
        />
      ) : activeMembers.length === 0 ? (
        <EmptyState
          title="No members yet"
          description="Add team members to collaborate in this workspace or project."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Members ({activeMembers.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">System Role</th>
                  <th className="px-5 py-3">
                    {scope === 'workspace' ? 'Workspace Role' : 'Project Role'}
                  </th>
                  <th className="px-5 py-3">Joined</th>
                  {canManage ? <th className="px-5 py-3 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeMembers.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">
                        {member.user.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {member.user.email}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant="default">{member.user.role}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      {canManage ? (
                        <Select
                          value={member.role}
                          onChange={(e) =>
                            updateRoleMutation.mutate({
                              targetUserId: member.userId,
                              role: e.target.value,
                            })
                          }
                          className="h-8 w-32 text-xs"
                        >
                          {scope === 'workspace' && member.role === 'ADMIN' ? (
                            <option value="ADMIN">ADMIN</option>
                          ) : null}
                          <option value="MANAGER">MANAGER</option>
                          <option value="MEMBER">MEMBER</option>
                        </Select>
                      ) : (
                        <Badge
                          variant={member.role === 'MEMBER' ? 'default' : 'teal'}
                        >
                          {member.role}
                        </Badge>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {formatDate(member.joinedAt)}
                    </td>
                    {canManage ? (
                      <td className="px-5 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeMutation.mutate(member.userId)}
                          title="Remove member"
                        >
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
