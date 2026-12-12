import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { ErrorState, LoadingState } from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { usersApi } from '@/services/api';
import { useAuthStore } from '@/store/auth.store';
import { useToastStore } from '@/store/toast.store';
import type { UserSummary } from '@/types/api';

function ProfileForm({ profile }: { profile: UserSummary }) {
  const setUser = useAuthStore((s) => s.setUser);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(profile.fullName);
  const [realtimeNotifications, setRealtimeNotifications] = useState(
    profile.preference?.realtimeNotifications ?? true,
  );
  const [deadlineReminders, setDeadlineReminders] = useState(
    profile.preference?.deadlineReminders ?? true,
  );
  const [timezone, setTimezone] = useState(
    profile.preference?.timezone ?? 'Asia/Ho_Chi_Minh',
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const updateMutation = useMutation({
    mutationFn: () =>
      usersApi.updateProfile({
        fullName,
        realtimeNotifications,
        deadlineReminders,
        timezone,
      }),
    onSuccess: (updated) => {
      setUser(updated);
      pushToast({ title: 'Profile updated', variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: (err) =>
      pushToast({
        title: 'Update failed',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      usersApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      pushToast({ title: 'Password updated', variant: 'success' });
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err) =>
      pushToast({
        title: 'Password update failed',
        description: getApiErrorMessage(err),
        variant: 'error',
      }),
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Profile Information</CardTitle>
          <Badge variant="teal">{profile.role}</Badge>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                <Input value={profile.email} disabled />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Timezone
              </label>
              <Select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh (UTC+7)</option>
                <option value="UTC">UTC</option>
                <option value="Asia/Singapore">Asia/Singapore (UTC+8)</option>
                <option value="America/New_York">America/New_York</option>
              </Select>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 p-3.5">
              <label className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-800">
                  Real-time Socket.IO Notifications
                </span>
                <input
                  type="checkbox"
                  checked={realtimeNotifications}
                  onChange={(e) => setRealtimeNotifications(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
              </label>
              <label className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-800">
                  Approaching Deadline Reminders (24h before due)
                </span>
                <input
                  type="checkbox"
                  checked={deadlineReminders}
                  onChange={(e) => setDeadlineReminders(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving...' : 'Save changes'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              passwordMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Current password
                </label>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  New password (min 8 chars)
                </label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="outline"
                disabled={passwordMutation.isPending}
              >
                {passwordMutation.isPending ? 'Updating...' : 'Update password'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function ProfilePage() {
  const { data: profile, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['profile'],
    queryFn: usersApi.getProfile,
  });

  if (isLoading) return <LoadingState label="Loading profile..." />;
  if (isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!profile) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          User Profile & Preferences
        </h1>
        <p className="text-sm text-slate-500">
          Manage your account details, notification preferences, and security.
        </p>
      </div>

      <ProfileForm key={profile.id} profile={profile} />
    </div>
  );
}
