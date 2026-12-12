# Entity Relationship Diagram (ERD) — Project Management System

## 1. Mermaid ERD

```mermaid
erDiagram
    User ||--o| UserPreference : "has 1-1"
    User ||--o{ RefreshToken : "owns"
    User ||--o{ Workspace : "owns"
    User ||--o{ WorkspaceMember : "belongs to"
    Workspace ||--o{ WorkspaceMember : "has members"
    Workspace ||--o{ Project : "contains"
    User ||--o{ Project : "creates"
    Project ||--o{ ProjectMember : "has members"
    User ||--o{ ProjectMember : "participates in"
    Project ||--o{ Task : "contains"
    User ||--o{ Task : "assigned to"
    User ||--o{ Task : "reports"
    Task ||--o{ TaskComment : "has comments"
    User ||--o{ TaskComment : "writes"
    User ||--o{ Notification : "receives"
    User ||--o{ Notification : "triggers"
    Workspace ||--o{ ActivityLog : "tracks"
    Project ||--o{ ActivityLog : "tracks"
    Task ||--o{ ActivityLog : "tracks"
    User ||--o{ ActivityLog : "performs"

    User {
        uuid id PK
        string email UK
        string passwordHash
        string fullName
        string avatarUrl
        enum role "ADMIN | MANAGER | MEMBER"
        boolean isActive
        datetime lastLoginAt
        datetime createdAt
        datetime updatedAt
    }

    UserPreference {
        uuid id PK
        uuid userId FK,UK
        boolean realtimeNotifications
        boolean deadlineReminders
        string timezone
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        uuid id PK
        uuid userId FK
        string tokenHash UK
        datetime expiresAt
        datetime revokedAt
        string userAgent
        string ipAddress
        datetime createdAt
        datetime updatedAt
    }

    Workspace {
        uuid id PK
        string name
        string slug UK
        string description
        uuid ownerId FK
        datetime createdAt
        datetime updatedAt
    }

    WorkspaceMember {
        uuid id PK
        uuid workspaceId FK
        uuid userId FK
        enum role "ADMIN | MANAGER | MEMBER"
        datetime joinedAt
        datetime createdAt
        datetime updatedAt
    }

    Project {
        uuid id PK
        uuid workspaceId FK
        string name
        string key
        string description
        enum status "PLANNING | ACTIVE | ON_HOLD | COMPLETED | ARCHIVED"
        datetime startDate
        datetime endDate
        uuid createdById FK
        datetime createdAt
        datetime updatedAt
    }

    ProjectMember {
        uuid id PK
        uuid projectId FK
        uuid userId FK
        enum role "MANAGER | MEMBER"
        datetime joinedAt
        datetime createdAt
        datetime updatedAt
    }

    Task {
        uuid id PK
        uuid projectId FK
        int taskNumber
        string code
        string title
        string description
        enum status "TODO | IN_PROGRESS | IN_REVIEW | DONE"
        enum priority "LOW | MEDIUM | HIGH | URGENT"
        float position
        datetime deadline
        datetime completedAt
        datetime deadlineNotifiedAt
        uuid assigneeId FK
        uuid reporterId FK
        datetime createdAt
        datetime updatedAt
    }

    TaskComment {
        uuid id PK
        uuid taskId FK
        uuid authorId FK
        string content
        datetime createdAt
        datetime updatedAt
    }

    Notification {
        uuid id PK
        uuid recipientId FK
        uuid actorId FK
        enum type "TASK_ASSIGNED | TASK_STATUS_CHANGED | COMMENT_ADDED | DEADLINE_APPROACHING | PROJECT_MEMBER_ADDED"
        string title
        string message
        string entityType
        uuid entityId
        uuid projectId
        boolean isRead
        datetime readAt
        datetime createdAt
        datetime updatedAt
    }

    ActivityLog {
        uuid id PK
        uuid workspaceId FK
        uuid projectId FK
        uuid taskId FK
        uuid actorId FK
        enum action
        string entityType
        uuid entityId
        json metadata
        datetime createdAt
        datetime updatedAt
    }
```

## 2. DBML Specification (for dbdiagram.io / pgAdmin review)

```dbml
Enum SystemRole {
  ADMIN
  MANAGER
  MEMBER
}

Enum ProjectRole {
  MANAGER
  MEMBER
}

Enum ProjectStatus {
  PLANNING
  ACTIVE
  ON_HOLD
  COMPLETED
  ARCHIVED
}

Enum TaskStatus {
  TODO
  IN_PROGRESS
  IN_REVIEW
  DONE
}

Enum TaskPriority {
  LOW
  MEDIUM
  HIGH
  URGENT
}

Enum NotificationType {
  TASK_ASSIGNED
  TASK_STATUS_CHANGED
  COMMENT_ADDED
  DEADLINE_APPROACHING
  PROJECT_MEMBER_ADDED
}

Enum ActivityAction {
  CREATED
  UPDATED
  DELETED
  STATUS_CHANGED
  ASSIGNED
  COMMENTED
  MEMBER_ADDED
  MEMBER_REMOVED
  ROLE_CHANGED
}

Table users {
  id uuid [pk]
  email varchar(255) [unique, not null]
  password_hash varchar(255) [not null]
  full_name varchar(120) [not null]
  avatar_url text
  role SystemRole [not null, default: 'MEMBER']
  is_active boolean [not null, default: true]
  last_login_at timestamptz
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table user_preferences {
  id uuid [pk]
  user_id uuid [unique, not null, ref: - users.id]
  realtime_notifications boolean [not null, default: true]
  deadline_reminders boolean [not null, default: true]
  timezone varchar(64) [not null, default: 'Asia/Ho_Chi_Minh']
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table refresh_tokens {
  id uuid [pk]
  user_id uuid [not null, ref: > users.id]
  token_hash varchar(255) [unique, not null]
  expires_at timestamptz [not null]
  revoked_at timestamptz
  user_agent varchar(255)
  ip_address varchar(64)
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table workspaces {
  id uuid [pk]
  name varchar(120) [not null]
  slug varchar(140) [unique, not null]
  description text
  owner_id uuid [not null, ref: > users.id]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table workspace_members {
  id uuid [pk]
  workspace_id uuid [not null, ref: > workspaces.id]
  user_id uuid [not null, ref: > users.id]
  role SystemRole [not null, default: 'MEMBER']
  joined_at timestamptz [not null]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]

  Indexes {
    (workspace_id, user_id) [unique]
  }
}

Table projects {
  id uuid [pk]
  workspace_id uuid [not null, ref: > workspaces.id]
  name varchar(150) [not null]
  key varchar(16) [not null]
  description text
  status ProjectStatus [not null, default: 'ACTIVE']
  start_date timestamptz
  end_date timestamptz
  created_by_id uuid [not null, ref: > users.id]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]

  Indexes {
    (workspace_id, key) [unique]
  }
}

Table project_members {
  id uuid [pk]
  project_id uuid [not null, ref: > projects.id]
  user_id uuid [not null, ref: > users.id]
  role ProjectRole [not null, default: 'MEMBER']
  joined_at timestamptz [not null]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]

  Indexes {
    (project_id, user_id) [unique]
  }
}

Table tasks {
  id uuid [pk]
  project_id uuid [not null, ref: > projects.id]
  task_number int [not null]
  code varchar(32) [not null]
  title varchar(255) [not null]
  description text
  status TaskStatus [not null, default: 'TODO']
  priority TaskPriority [not null, default: 'MEDIUM']
  position float [not null, default: 1000]
  deadline timestamptz
  completed_at timestamptz
  deadline_notified_at timestamptz
  assignee_id uuid [ref: > users.id]
  reporter_id uuid [not null, ref: > users.id]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]

  Indexes {
    (project_id, task_number) [unique]
    (project_id, code) [unique]
    (project_id, status, position)
    (assignee_id, status)
    (deadline)
  }
}

Table task_comments {
  id uuid [pk]
  task_id uuid [not null, ref: > tasks.id]
  author_id uuid [not null, ref: > users.id]
  content text [not null]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table notifications {
  id uuid [pk]
  recipient_id uuid [not null, ref: > users.id]
  actor_id uuid [ref: > users.id]
  type NotificationType [not null]
  title varchar(200) [not null]
  message text [not null]
  entity_type varchar(50) [not null]
  entity_id uuid [not null]
  project_id uuid
  is_read boolean [not null, default: false]
  read_at timestamptz
  created_at timestamptz [not null]
  updated_at timestamptz [not null]

  Indexes {
    (recipient_id, is_read, created_at)
  }
}

Table activity_logs {
  id uuid [pk]
  workspace_id uuid [ref: > workspaces.id]
  project_id uuid [ref: > projects.id]
  task_id uuid [ref: > tasks.id]
  actor_id uuid [not null, ref: > users.id]
  action ActivityAction [not null]
  entity_type varchar(50) [not null]
  entity_id uuid [not null]
  metadata jsonb
  created_at timestamptz [not null]
  updated_at timestamptz [not null]

  Indexes {
    (workspace_id, created_at)
    (project_id, created_at)
    (task_id, created_at)
  }
}
```

## 3. Quy tắc toàn vẹn & Xóa dữ liệu an toàn (Referential Integrity)

- **User**: Không xóa cứng khi còn dữ liệu lịch sử (`onDelete: Restrict` ở `Workspace.owner`, `Project.createdBy`, `Task.reporter`, `ActivityLog.actor`). Hỗ trợ vô hiệu hóa tài khoản (`isActive = false`). Nếu `assignee` bị gỡ hoặc vô hiệu hóa: `Task.assignee` dùng `onDelete: SetNull`.
- **Workspace -> WorkspaceMember / Project**: `onDelete: Cascade` đối với thành viên workspace (`WorkspaceMember`), nhưng `Project` dùng `onDelete: Restrict` để tránh xóa nhầm toàn bộ dự án khi xóa workspace (phải archive/xóa project trước, hoặc qua endpoint có kiểm tra quyền `ADMIN`).
- **Project -> ProjectMember / Task**: `ProjectMember` dùng `onDelete: Cascade`. `Task` dùng `onDelete: Cascade` khi chủ đích xóa Project.
- **Task -> TaskComment**: `onDelete: Cascade` (xóa task thì xóa bình luận đi kèm).
- **ActivityLog**: `workspace`, `project`, `task` dùng `onDelete: SetNull` để giữ lại audit trail ngay cả khi entity bị xóa.
- **RefreshToken & UserPreference**: `onDelete: Cascade` khi xóa `User`.
