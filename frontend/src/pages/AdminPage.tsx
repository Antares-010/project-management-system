import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, ShieldCheck } from 'lucide-react';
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
import { Input, Select } from '@/components/ui/input';
import { ErrorState, LoadingState } from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { formatDate } from '@/lib/utils';
import { dashboardApi, usersApi } from '@/services/api';
import { useToastStore } from '@/store/toast.store';
import type { SystemRole } from '@/types/api';

export function AdminPage() {
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<SystemRole>('MEMBER');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: sysStats } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: dashboardApi.getAdminStats,
  });

  const {
    data: usersRes,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['admin-users', search, roleFilter],
    queryFn: () =>
      usersApi.adminList({
        search: search || undefined,
        role: (roleFilter as SystemRole) || undefined,
        limit: 50,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      usersApi.adminCreate({ email, fullName, password, role }),
    onSuccess: () => {
      pushToast({ title: 'User account created', variant: 'success' });
      setCreateOpen(false);
      setEmail('');
      setFullName('');
      setPassword('');
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (err) => setErrorMsg(getApiErrorMessage(err)),
  });

  const updateUserMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { role?: SystemRole; isActive?: boolean };
    }) => usersApi.adminUpdate(id, payload),
    onSuccess: () => {
      pushToast({ title: 'User updated', variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (err) =>
      pushToast({
        title: 'Failed to update user',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  if (isLoading) return <LoadingState label="Loading system administration..." />;
  if (isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  const users = usersRes?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-teal-600" />
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Admin Management
            </h1>
          </div>
          <p className="text-sm text-slate-500">
            System-wide statistics, user provisioning, and global RBAC role control.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Create Account
        </Button>
      </div>

      {sysStats ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {[
            { label: 'Total Users', value: sysStats.totalUsers },
            { label: 'Active Users', value: sysStats.activeUsers },
            { label: 'Workspaces', value: sysStats.totalWorkspaces },
            { label: 'Projects', value: sysStats.totalProjects },
            { label: 'Tasks', value: sysStats.totalTasks },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search accounts by name or email..."
            className="pl-9"
          />
        </div>
        <Select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="">All roles</option>
          <option value="ADMIN">ADMIN</option>
          <option value="MANAGER">MANAGER</option>
          <option value="MEMBER">MEMBER</option>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>User Accounts ({users.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">System Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{u.fullName}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-5 py-3">
                    <Select
                      value={u.role}
                      onChange={(e) =>
                        updateUserMutation.mutate({
                          id: u.id,
                          payload: { role: e.target.value as SystemRole },
                        })
                      }
                      className="h-8 w-32 text-xs"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="MANAGER">MANAGER</option>
                      <option value="MEMBER">MEMBER</option>
                    </Select>
                  </td>
                  <td className="px-5 py-3">
                    <Badge variant={u.isActive ? 'emerald' : 'rose'}>
                      {u.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500">
                    {formatDate(u.createdAt)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        updateUserMutation.mutate({
                          id: u.id,
                          payload: { isActive: !u.isActive },
                        })
                      }
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create User Account</DialogTitle>
            <DialogDescription>
              Provision a new Admin, Manager, or Member account.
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
                Full name
              </label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Email
              </label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Initial password (min 8 chars)
              </label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Role
              </label>
              <Select
                value={role}
                onChange={(e) => setRole(e.target.value as SystemRole)}
              >
                <option value="MEMBER">MEMBER</option>
                <option value="MANAGER">MANAGER</option>
                <option value="ADMIN">ADMIN</option>
              </Select>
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
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create user'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
