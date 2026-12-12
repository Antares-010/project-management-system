import { apiClient } from '@/lib/axios';
import type {
  ActivityLogItem,
  AdminSystemStats,
  ApiEnvelope,
  DashboardStats,
  NotificationItem,
  PaginatedMeta,
  Project,
  ProjectMember,
  ProjectRole,
  ProjectStatus,
  SystemRole,
  Task,
  TaskComment,
  TaskPriority,
  TaskStatus,
  UserSummary,
  Workspace,
  WorkspaceMember,
} from '@/types/api';

export const authApi = {
  login: async (payload: { email: string; password: string }) => {
    const res = await apiClient.post<
      ApiEnvelope<{
        accessToken: string;
        refreshToken: string;
        user: UserSummary;
      }>
    >('/auth/login', payload);
    return res.data.data;
  },
  register: async (payload: {
    email: string;
    password: string;
    fullName: string;
  }) => {
    const res = await apiClient.post<
      ApiEnvelope<{
        accessToken: string;
        refreshToken: string;
        user: UserSummary;
      }>
    >('/auth/register', payload);
    return res.data.data;
  },
  logout: async (refreshToken?: string | null) => {
    await apiClient.post('/auth/logout', { refreshToken });
  },
  me: async () => {
    const res = await apiClient.get<ApiEnvelope<UserSummary>>('/auth/me');
    return res.data.data;
  },
};

export const usersApi = {
  getProfile: async () => {
    const res = await apiClient.get<ApiEnvelope<UserSummary>>('/users/profile');
    return res.data.data;
  },
  updateProfile: async (payload: {
    fullName?: string;
    avatarUrl?: string;
    realtimeNotifications?: boolean;
    deadlineReminders?: boolean;
    timezone?: string;
  }) => {
    const res = await apiClient.patch<ApiEnvelope<UserSummary>>(
      '/users/profile',
      payload,
    );
    return res.data.data;
  },
  changePassword: async (payload: {
    currentPassword: string;
    newPassword: string;
  }) => {
    const res = await apiClient.patch<ApiEnvelope<{ updated: boolean }>>(
      '/users/change-password',
      payload,
    );
    return res.data.data;
  },
  search: async (q: string) => {
    const res = await apiClient.get<ApiEnvelope<UserSummary[]>>(
      '/users/search',
      { params: { q } },
    );
    return res.data.data;
  },
  adminList: async (params?: {
    search?: string;
    role?: SystemRole;
    page?: number;
    limit?: number;
  }) => {
    const res = await apiClient.get<ApiEnvelope<UserSummary[]>>('/users', {
      params,
    });
    return { items: res.data.data, meta: res.data.meta as PaginatedMeta };
  },
  adminCreate: async (payload: {
    email: string;
    password: string;
    fullName: string;
    role: SystemRole;
  }) => {
    const res = await apiClient.post<ApiEnvelope<UserSummary>>(
      '/users',
      payload,
    );
    return res.data.data;
  },
  adminUpdate: async (
    id: string,
    payload: { fullName?: string; role?: SystemRole; isActive?: boolean },
  ) => {
    const res = await apiClient.patch<ApiEnvelope<UserSummary>>(
      `/users/${id}`,
      payload,
    );
    return res.data.data;
  },
};

export const workspacesApi = {
  list: async () => {
    const res = await apiClient.get<ApiEnvelope<Workspace[]>>('/workspaces');
    return res.data.data;
  },
  get: async (id: string) => {
    const res = await apiClient.get<ApiEnvelope<Workspace>>(`/workspaces/${id}`);
    return res.data.data;
  },
  create: async (payload: { name: string; description?: string }) => {
    const res = await apiClient.post<ApiEnvelope<Workspace>>(
      '/workspaces',
      payload,
    );
    return res.data.data;
  },
  update: async (
    id: string,
    payload: { name?: string; description?: string },
  ) => {
    const res = await apiClient.patch<ApiEnvelope<Workspace>>(
      `/workspaces/${id}`,
      payload,
    );
    return res.data.data;
  },
  remove: async (id: string) => {
    const res = await apiClient.delete(`/workspaces/${id}`);
    return res.data.data;
  },
};

export const membersApi = {
  listWorkspaceMembers: async (workspaceId: string) => {
    const res = await apiClient.get<ApiEnvelope<WorkspaceMember[]>>(
      `/workspaces/${workspaceId}/members`,
    );
    return res.data.data;
  },
  addWorkspaceMember: async (
    workspaceId: string,
    payload: { email?: string; userId?: string; role?: SystemRole },
  ) => {
    const res = await apiClient.post<ApiEnvelope<WorkspaceMember>>(
      `/workspaces/${workspaceId}/members`,
      payload,
    );
    return res.data.data;
  },
  updateWorkspaceMemberRole: async (
    workspaceId: string,
    userId: string,
    role: SystemRole,
  ) => {
    const res = await apiClient.patch<ApiEnvelope<WorkspaceMember>>(
      `/workspaces/${workspaceId}/members/${userId}`,
      { role },
    );
    return res.data.data;
  },
  removeWorkspaceMember: async (workspaceId: string, userId: string) => {
    await apiClient.delete(`/workspaces/${workspaceId}/members/${userId}`);
  },
  listProjectMembers: async (projectId: string) => {
    const res = await apiClient.get<ApiEnvelope<ProjectMember[]>>(
      `/projects/${projectId}/members`,
    );
    return res.data.data;
  },
  addProjectMember: async (
    projectId: string,
    payload: { email?: string; userId?: string; role?: ProjectRole },
  ) => {
    const res = await apiClient.post<ApiEnvelope<ProjectMember>>(
      `/projects/${projectId}/members`,
      payload,
    );
    return res.data.data;
  },
  updateProjectMemberRole: async (
    projectId: string,
    userId: string,
    role: ProjectRole,
  ) => {
    const res = await apiClient.patch<ApiEnvelope<ProjectMember>>(
      `/projects/${projectId}/members/${userId}`,
      { role },
    );
    return res.data.data;
  },
  removeProjectMember: async (projectId: string, userId: string) => {
    await apiClient.delete(`/projects/${projectId}/members/${userId}`);
  },
};

export const projectsApi = {
  list: async (params?: {
    workspaceId?: string;
    status?: ProjectStatus;
    search?: string;
  }) => {
    const res = await apiClient.get<ApiEnvelope<Project[]>>('/projects', {
      params,
    });
    return res.data.data;
  },
  get: async (id: string) => {
    const res = await apiClient.get<ApiEnvelope<Project>>(`/projects/${id}`);
    return res.data.data;
  },
  create: async (payload: {
    workspaceId: string;
    name: string;
    key: string;
    description?: string;
    status?: ProjectStatus;
    startDate?: string;
    endDate?: string;
  }) => {
    const res = await apiClient.post<ApiEnvelope<Project>>('/projects', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      name?: string;
      description?: string;
      status?: ProjectStatus;
      startDate?: string | null;
      endDate?: string | null;
    },
  ) => {
    const res = await apiClient.patch<ApiEnvelope<Project>>(
      `/projects/${id}`,
      payload,
    );
    return res.data.data;
  },
  remove: async (id: string) => {
    await apiClient.delete(`/projects/${id}`);
  },
};

export const tasksApi = {
  list: async (params?: {
    projectId?: string;
    workspaceId?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    assigneeId?: string;
    overdue?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const res = await apiClient.get<ApiEnvelope<Task[]>>('/tasks', {
      params: {
        ...params,
        overdue: params?.overdue ? 'true' : undefined,
      },
    });
    return { items: res.data.data, meta: res.data.meta as PaginatedMeta };
  },
  get: async (id: string) => {
    const res = await apiClient.get<ApiEnvelope<Task>>(`/tasks/${id}`);
    return res.data.data;
  },
  create: async (payload: {
    projectId: string;
    title: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    deadline?: string;
    assigneeId?: string;
  }) => {
    const res = await apiClient.post<ApiEnvelope<Task>>('/tasks', payload);
    return res.data.data;
  },
  update: async (
    id: string,
    payload: {
      title?: string;
      description?: string | null;
      status?: TaskStatus;
      priority?: TaskPriority;
      deadline?: string | null;
      assigneeId?: string | null;
    },
  ) => {
    const res = await apiClient.patch<ApiEnvelope<Task>>(`/tasks/${id}`, payload);
    return res.data.data;
  },
  move: async (
    id: string,
    payload: { status: TaskStatus; position: number },
  ) => {
    const res = await apiClient.patch<ApiEnvelope<Task>>(
      `/tasks/${id}/move`,
      payload,
    );
    return res.data.data;
  },
  remove: async (id: string) => {
    await apiClient.delete(`/tasks/${id}`);
  },
};

export const commentsApi = {
  list: async (taskId: string) => {
    const res = await apiClient.get<ApiEnvelope<TaskComment[]>>(
      `/tasks/${taskId}/comments`,
    );
    return res.data.data;
  },
  create: async (taskId: string, content: string) => {
    const res = await apiClient.post<ApiEnvelope<TaskComment>>(
      `/tasks/${taskId}/comments`,
      { content },
    );
    return res.data.data;
  },
  remove: async (commentId: string) => {
    await apiClient.delete(`/comments/${commentId}`);
  },
};

export const notificationsApi = {
  list: async (params?: { unreadOnly?: boolean; page?: number; limit?: number }) => {
    const res = await apiClient.get<ApiEnvelope<NotificationItem[]>>(
      '/notifications',
      { params },
    );
    return { items: res.data.data, meta: res.data.meta as PaginatedMeta };
  },
  unreadCount: async () => {
    const res = await apiClient.get<ApiEnvelope<{ unreadCount: number }>>(
      '/notifications/unread-count',
    );
    return res.data.data.unreadCount;
  },
  markAsRead: async (id: string) => {
    const res = await apiClient.patch<ApiEnvelope<NotificationItem>>(
      `/notifications/${id}/read`,
    );
    return res.data.data;
  },
  markAllRead: async () => {
    const res = await apiClient.patch<ApiEnvelope<{ updatedCount: number }>>(
      '/notifications/read-all',
    );
    return res.data.data;
  },
};

export const dashboardApi = {
  getStats: async (workspaceId?: string) => {
    const res = await apiClient.get<ApiEnvelope<DashboardStats>>('/dashboard', {
      params: workspaceId ? { workspaceId } : undefined,
    });
    return res.data.data;
  },
  getAdminStats: async () => {
    const res = await apiClient.get<ApiEnvelope<AdminSystemStats>>(
      '/dashboard/admin',
    );
    return res.data.data;
  },
};

export const activityLogsApi = {
  list: async (params?: {
    workspaceId?: string;
    projectId?: string;
    taskId?: string;
    page?: number;
    limit?: number;
  }) => {
    const res = await apiClient.get<ApiEnvelope<ActivityLogItem[]>>(
      '/activity-logs',
      { params },
    );
    return { items: res.data.data, meta: res.data.meta as PaginatedMeta };
  },
};
