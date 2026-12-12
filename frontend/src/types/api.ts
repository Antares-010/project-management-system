export type SystemRole = 'ADMIN' | 'MANAGER' | 'MEMBER';
export type ProjectRole = 'MANAGER' | 'MEMBER';
export type ProjectStatus =
  | 'PLANNING'
  | 'ACTIVE'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'ARCHIVED';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'TASK_STATUS_CHANGED'
  | 'COMMENT_ADDED'
  | 'DEADLINE_APPROACHING'
  | 'PROJECT_MEMBER_ADDED';

export interface UserPreference {
  id: string;
  userId: string;
  realtimeNotifications: boolean;
  deadlineReminders: boolean;
  timezone: string;
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: SystemRole;
  isActive?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
  preference?: UserPreference | null;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  owner?: Pick<UserSummary, 'id' | 'fullName' | 'email' | 'avatarUrl'>;
  _count?: {
    members: number;
    projects: number;
  };
  members?: WorkspaceMember[];
  projects?: Project[];
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  role: SystemRole;
  joinedAt: string;
  user: UserSummary;
}

export interface ProjectStats {
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  completionRate: number;
}

export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  key: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string | null;
  endDate: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  workspace?: { id: string; name: string; slug: string };
  createdBy?: { id: string; fullName: string; email: string };
  _count?: { members: number; tasks: number };
  stats?: ProjectStats;
  members?: ProjectMember[];
  canManage?: boolean;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectRole;
  joinedAt: string;
  user: UserSummary;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: Pick<UserSummary, 'id' | 'fullName' | 'email' | 'avatarUrl' | 'role'>;
}

export interface Task {
  id: string;
  projectId: string;
  taskNumber: number;
  code: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  deadline: string | null;
  completedAt: string | null;
  assigneeId: string | null;
  reporterId: string;
  createdAt: string;
  updatedAt: string;
  project?: {
    id: string;
    name: string;
    key: string;
    workspaceId: string;
  };
  assignee?: Pick<UserSummary, 'id' | 'fullName' | 'email' | 'avatarUrl'> | null;
  reporter?: Pick<UserSummary, 'id' | 'fullName' | 'email' | 'avatarUrl'>;
  _count?: { comments: number };
  comments?: TaskComment[];
  canEditDetails?: boolean;
  canUpdateStatus?: boolean;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  entityType: string;
  entityId: string;
  projectId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  actor?: Pick<UserSummary, 'id' | 'fullName' | 'email' | 'avatarUrl'> | null;
}

export interface ActivityLogItem {
  id: string;
  workspaceId: string | null;
  projectId: string | null;
  taskId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: Pick<UserSummary, 'id' | 'fullName' | 'email' | 'avatarUrl'>;
  project?: { id: string; key: string; name: string } | null;
  task?: { id: string; code: string; title: string } | null;
}

export interface DashboardStats {
  summary: {
    totalProjects: number;
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    inReviewTasks: number;
    todoTasks: number;
    overdueTasks: number;
    completionRate: number;
  };
  statusDistribution: { status: TaskStatus; label: string; count: number }[];
  priorityDistribution: { priority: TaskPriority; count: number }[];
  workloadByMember: {
    userId: string;
    fullName: string;
    email: string;
    total: number;
    completed: number;
    inProgress: number;
    overdue: number;
  }[];
  projectProgress: {
    projectId: string;
    key: string;
    name: string;
    status: ProjectStatus;
    workspaceName: string;
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
    completionRate: number;
  }[];
  recentActivity: ActivityLogItem[];
}

export interface AdminSystemStats {
  totalUsers: number;
  activeUsers: number;
  totalWorkspaces: number;
  totalProjects: number;
  totalTasks: number;
  usersByRole: { role: SystemRole; count: number }[];
}

export interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount?: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: PaginatedMeta;
  timestamp: string;
}
