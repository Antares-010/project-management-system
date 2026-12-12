# Architecture & RBAC Specification — Project Management System

## 1. High-Level System Architecture

```mermaid
flowchart LR
    UI["React + Vite + TypeScript\n(Tailwind + shadcn/ui + Zustand + TanStack Query)"]
    WS["Socket.IO Client"]
    API["NestJS REST API\n(/api/v1 + Swagger)"]
    GW["NestJS WebSocket Gateway\n(JWT Auth + Rooms)"]
    CRON["NestJS Scheduler\n(Deadline Reminder Cron)"]
    PRISMA["Prisma ORM"]
    PG[("PostgreSQL")]

    UI -->|Axios + Bearer JWT| API
    UI <-->|Realtime Events| WS
    WS <-->|JWT Handshake| GW
    API --> PRISMA
    GW --> PRISMA
    CRON --> PRISMA
    CRON -->|Emit Notification| GW
    PRISMA --> PG
```

## 2. Backend Module Layout (`backend/src`)

- `prisma/`: `PrismaModule` & `PrismaService` (PostgreSQL connection lifecycle + graceful shutdown)
- `common/`:
  - `decorators/`: `@CurrentUser()`, `@Roles()`, `@Public()`, `@WorkspaceRoles()`
  - `guards/`: `JwtAuthGuard`, `RolesGuard`, `WorkspaceAccessGuard`, `ProjectAccessGuard`
  - `filters/`: `AllExceptionsFilter` (unified JSON error format)
  - `interceptors/`: `TransformResponseInterceptor` (unified `{ success, data, meta, timestamp }` format)
  - `dto/`: `PaginationQueryDto`
- `auth/`: Register, Login, Refresh Token rotation (hashed in DB), Logout, `/auth/me`
- `users/`: User management (Admin CRUD/status/role) + Self profile & `UserPreference` (1-1)
- `workspaces/`: Workspace CRUD + Workspace membership
- `members/`: WorkspaceMember & ProjectMember management (add, update role, remove)
- `projects/`: Project CRUD + Project statistics & member filtering
- `tasks/`: Task CRUD, Kanban column move & reorder (`position`), search/filter/pagination, deadline/priority
- `comments/`: Task comments CRUD + realtime event + ActivityLog
- `notifications/`: Persistent PostgreSQL notifications, unread count, mark read/all read + Socket.IO Gateway + Deadline Cron
- `dashboard/`: Aggregated PostgreSQL queries for system/workspace/project stats, workload per member, progress per project
- `activity-logs/`: Audit trail queries by workspace, project, or task

## 3. RBAC Permission Matrix

| Capability | ADMIN | MANAGER | MEMBER |
|---|---|---|---|
| Manage all users & system roles | Yes | No | No |
| View system-wide dashboard stats | Yes | No | No |
| Create / Delete Workspace | Yes | Yes (own workspaces) | No |
| Manage Workspace & Workspace Members | Yes | Yes (managed workspaces) | Read-only (joined) |
| Create / Edit / Delete Project | Yes | Yes (in managed workspaces) | No |
| Manage Project Members | Yes | Yes (in managed projects/workspaces) | No |
| Create / Assign / Set Deadline on Task | Yes | Yes | No (cannot assign/change deadline of others' tasks; can view assigned) |
| Update Task Status / Move Kanban | Yes | Yes | Yes (assigned tasks or project tasks per policy) |
| Comment on Tasks | Yes | Yes | Yes (joined projects) |
| View Activity Logs & Notifications | Yes | Yes (scoped) | Yes (own/project scoped) |
