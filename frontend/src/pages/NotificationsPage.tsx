import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { cn, formatDateTime } from '@/lib/utils';
import { notificationsApi } from '@/services/api';
import { useToastStore } from '@/store/toast.store';

export function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['notifications', 'list', unreadOnly],
    queryFn: () => notificationsApi.list({ unreadOnly, limit: 50 }),
  });

  const markReadMutation = useMutation({
    mutationFn: notificationsApi.markAsRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: (res) => {
      pushToast({
        title: `Marked ${res.updatedCount} notifications as read`,
        variant: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  if (isLoading) return <LoadingState label="Loading notifications..." />;
  if (isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  const notifications = data?.items ?? [];
  const unreadCount = data?.meta?.unreadCount ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="text-sm text-slate-500">
            Real-time task assignments, status changes, comments, and deadline alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={unreadOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setUnreadOnly((v) => !v)}
          >
            {unreadOnly ? 'Showing Unread' : `Unread (${unreadCount})`}
          </Button>
          {unreadCount > 0 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => markAllMutation.mutate()}
              disabled={markAllMutation.isPending}
            >
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          ) : null}
        </div>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="No notifications match this filter."
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-slate-100 p-0">
            {notifications.map((item) => {
              const targetLink =
                item.entityType === 'TASK'
                  ? `/tasks/${item.entityId}`
                  : item.entityType === 'PROJECT'
                    ? `/projects/${item.entityId}`
                    : '/dashboard';

              return (
                <div
                  key={item.id}
                  className={cn(
                    'flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center',
                    !item.isRead && 'bg-teal-50/40',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                        item.isRead
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-teal-100 text-teal-700',
                      )}
                    >
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={targetLink}
                          className="text-sm font-semibold text-slate-900 hover:text-teal-700"
                        >
                          {item.title}
                        </Link>
                        <Badge variant={item.isRead ? 'default' : 'teal'}>
                          {item.type.replaceAll('_', ' ')}
                        </Badge>
                      </div>
                      <p className="text-sm text-slate-600">{item.message}</p>
                      <p className="text-xs text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  {!item.isRead ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markReadMutation.mutate(item.id)}
                      disabled={markReadMutation.isPending}
                    >
                      <Check className="h-4 w-4" />
                      Mark read
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
