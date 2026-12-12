import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui/state-views';
import { getApiErrorMessage } from '@/lib/axios';
import { formatDateTime } from '@/lib/utils';
import { dashboardApi } from '@/services/api';
import { useAuthStore } from '@/store/auth.store';

const STATUS_COLORS: Record<string, string> = {
  TODO: '#64748b',
  IN_PROGRESS: '#0d9488',
  IN_REVIEW: '#d97706',
  DONE: '#059669',
};

export function DashboardPage() {
  const activeWorkspaceId = useAuthStore((s) => s.activeWorkspaceId);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', activeWorkspaceId ?? 'all'],
    queryFn: () => dashboardApi.getStats(activeWorkspaceId ?? undefined),
  });

  if (isLoading) return <LoadingState label="Loading analytics dashboard..." />;
  if (isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) return null;

  const { summary, statusDistribution, workloadByMember, projectProgress, recentActivity } =
    data;

  const kpis = [
    {
      label: 'Total Projects',
      value: summary.totalProjects,
      icon: FolderKanban,
      accent: 'text-slate-700 bg-slate-100',
    },
    {
      label: 'Total Tasks',
      value: summary.totalTasks,
      icon: ListTodo,
      accent: 'text-teal-700 bg-teal-50',
    },
    {
      label: 'Completed',
      value: summary.completedTasks,
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'In Progress',
      value: summary.inProgressTasks + summary.inReviewTasks,
      icon: Clock,
      accent: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Overdue Tasks',
      value: summary.overdueTasks,
      icon: AlertTriangle,
      accent: 'text-rose-700 bg-rose-50',
    },
    {
      label: 'Completion Rate',
      value: `${summary.completionRate}%`,
      icon: TrendingUp,
      accent: 'text-teal-700 bg-teal-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Delivery Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Live project progress, task throughput, and team workload from PostgreSQL.
          </p>
        </div>
        <Link
          to="/kanban"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700"
        >
          Open Kanban Board
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    {kpi.label}
                  </span>
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg ${kpi.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {kpi.value}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tasks by Status</CardTitle>
          </CardHeader>
          <CardContent>
            {summary.totalTasks === 0 ? (
              <EmptyState
                title="No tasks yet"
                description="Create tasks inside a project to view status breakdown."
              />
            ) : (
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="h-60 w-full sm:w-1/2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusDistribution}
                        dataKey="count"
                        nameKey="label"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {statusDistribution.map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={STATUS_COLORS[entry.status] ?? '#94a3b8'}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full space-y-2.5 sm:w-1/2">
                  {statusDistribution.map((item) => (
                    <div
                      key={item.status}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: STATUS_COLORS[item.status],
                          }}
                        />
                        {item.label}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Workload by Member</CardTitle>
          </CardHeader>
          <CardContent>
            {workloadByMember.length === 0 ? (
              <EmptyState
                title="No assigned tasks"
                description="Assign tasks to team members to visualize workload distribution."
              />
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={workloadByMember}
                    margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="fullName"
                      tick={{ fontSize: 12, fill: '#475569' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#475569' }}
                    />
                    <Tooltip />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      stackId="a"
                      fill="#059669"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="inProgress"
                      name="In Progress"
                      stackId="a"
                      fill="#0d9488"
                    />
                    <Bar
                      dataKey="overdue"
                      name="Overdue"
                      fill="#dc2626"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Project Progress + Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Project Progress</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {projectProgress.length === 0 ? (
              <EmptyState
                title="No projects found"
                description="Create a project to start tracking delivery progress."
              />
            ) : (
              projectProgress.map((proj) => (
                <Link
                  key={proj.projectId}
                  to={`/projects/${proj.projectId}`}
                  className="block rounded-lg border border-slate-100 p-3.5 transition-colors hover:border-teal-200 hover:bg-slate-50/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                        {proj.key}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {proj.name}
                      </span>
                      <span className="text-xs text-slate-400">
                        · {proj.workspaceName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {proj.overdueTasks > 0 ? (
                        <Badge variant="rose">
                          {proj.overdueTasks} overdue
                        </Badge>
                      ) : null}
                      <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        {proj.completedTasks}/{proj.totalTasks} ({proj.completionRate}%)
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all"
                      style={{ width: `${proj.completionRate}%` }}
                    />
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentActivity.length === 0 ? (
              <p className="text-sm text-slate-500">No recent activity logged.</p>
            ) : (
              recentActivity.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-col gap-0.5 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0"
                >
                  <p className="text-xs text-slate-800">
                    <span className="font-semibold">{act.actor.fullName}</span>{' '}
                    <span className="text-slate-500">
                      {act.action.toLowerCase().replace('_', ' ')}
                    </span>{' '}
                    <span className="font-medium">{act.entityType}</span>
                    {act.task ? (
                      <Link
                        to={`/tasks/${act.task.id}`}
                        className="ml-1 font-mono text-teal-700 hover:underline"
                      >
                        {act.task.code}
                      </Link>
                    ) : null}
                  </p>
                  <span className="text-[11px] text-slate-400">
                    {formatDateTime(act.createdAt)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
