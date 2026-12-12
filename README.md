# AtlasPM — Project Management System (Full-stack SaaS)

A production-grade Project & Task Management System built with **NestJS**, **TypeScript**, **Prisma ORM**, **PostgreSQL**, **Socket.IO**, and **React + Vite + Tailwind CSS + shadcn/ui**.

## Key Features

- **Authentication & Security**: JWT Access + Refresh Token rotation (hashed SHA-256 tokens stored in PostgreSQL), `bcrypt` password hashing, global `ValidationPipe`, unified API envelope & exception filter.
- **Role-Based Access Control (RBAC)**: Backend-enforced `ADMIN`, `MANAGER`, and `MEMBER` permissions using NestJS Guards (`JwtAuthGuard`, `RolesGuard`), custom decorators (`@Roles`, `@Public`, `@CurrentUser`), and workspace/project membership enforcement (`AccessControlService`).
- **Workspaces & Projects**: Multi-workspace support per user, project keys (e.g. `CORE-1`), project status lifecycle, and member management.
- **Kanban Board & Task Management**: Drag-and-drop Kanban board (`@dnd-kit`) with persistent floating-point column ordering, task assignment, priorities, deadlines, search/filtering, and threaded comments.
- **Real-time Notifications & Deadline Cron**: Authenticated Socket.IO WebSocket Gateway (`user:<id>` and `project:<id>` rooms), persistent PostgreSQL notifications, and an automated `@Cron` job checking tasks due within 24 hours.
- **Analytics Dashboard & Activity Log**: Real-time PostgreSQL aggregations for KPIs, status distribution, member workload (`Recharts`), project progress bars, and full audit trails (`ActivityLog`).
- **API Documentation**: Interactive Swagger / OpenAPI UI at `/api/docs`.

---

## Documentation

- **Database ERD (Mermaid + DBML)**: [docs/ERD.md](./docs/ERD.md)
- **System Architecture & RBAC Matrix**: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | NestJS 12, TypeScript, Prisma 6, PostgreSQL, Passport JWT, bcrypt, Socket.IO, Swagger/OpenAPI, `@nestjs/schedule` |
| **Frontend** | React 19, Vite 8, TypeScript, Tailwind CSS v4, Radix UI (`shadcn/ui` primitives), React Router, TanStack Query, Zustand, Axios, `@dnd-kit`, Recharts, Socket.IO Client |
| **Testing & Infra** | Jest, Supertest, Docker, Docker Compose, Nginx |

---

## Quick Start (Local Development)

### 1. Start PostgreSQL

By default, `.env` maps the project's PostgreSQL container (`pms-postgres`) to host port **`5433`** so it will not conflict with any existing service listening on `5432`.

```bash
docker compose up -d postgres
```

> **Using your local Ubuntu PostgreSQL 18 instead?**  
> If you prefer connecting to a local PostgreSQL instance on port `5432`, update `DATABASE_URL` in both `.env` and `backend/.env` to point to `localhost:5432` with your local credentials.

### 2. Backend Setup (Migrate, Seed & Run)

```bash
cd backend
cp -n .env.example .env   # Already preconfigured for localhost:5433
pnpm install
npx prisma migrate dev
npx prisma db seed
pnpm run start:dev
```

- **Backend API**: `http://localhost:3000/api/v1`
- **Swagger Docs**: `http://localhost:3000/api/docs`

### 3. Frontend Setup

```bash
cd frontend
cp -n .env.example .env
pnpm install
pnpm run dev
```

- **Frontend App**: `http://localhost:5173`

---

## Demo Accounts (Seeded)

All seeded accounts share the password: **`Password123!`**

| Role | Email | Capabilities |
|---|---|---|
| `ADMIN` | `admin@pms.dev` | Full system access, user management, global stats, all workspaces & projects |
| `MANAGER` | `manager@pms.dev` | Workspace & project management, member invitations, task assignment & deadlines |
| `MEMBER` | `member@pms.dev` | View joined projects, update own task status/Kanban position, comment, notifications |

---

## Connecting pgAdmin 4 to PostgreSQL

1. Open **pgAdmin 4**.
2. Right-click **Servers** → **Register** → **Server...**
3. **General** tab:
   - Name: `AtlasPM Local`
4. **Connection** tab:
   - Host name/address: `localhost`
   - Port: `5433` *(or `5432` if using host PostgreSQL)*
   - Maintenance database: `pms_db`
   - Username: `pms_user`
   - Password: `pms_password`
5. Click **Save**.
6. Expand **Servers → AtlasPM Local → Databases → pms_db → Schemas → public → Tables** to inspect all 11 tables (`users`, `user_preferences`, `refresh_tokens`, `workspaces`, `workspace_members`, `projects`, `project_members`, `tasks`, `task_comments`, `notifications`, `activity_logs`) and their Foreign Key constraints.

Useful SQL verification queries in pgAdmin Query Tool:

```sql
-- Inspect project task counts and completion
SELECT p.key, p.name, t.status, COUNT(*) AS task_count
FROM projects p
LEFT JOIN tasks t ON t.project_id = p.id
GROUP BY p.key, p.name, t.status
ORDER BY p.key, t.status;

-- Inspect recent activity logs
SELECT a.created_at, u.email AS actor, a.action, a.entity_type, a.metadata
FROM activity_logs a
JOIN users u ON u.id = a.actor_id
ORDER BY a.created_at DESC
LIMIT 20;
```

---

## Running Tests

```bash
cd backend
pnpm test           # Unit tests (AuthService, TasksService RBAC, RolesGuard, AppController)
pnpm run test:e2e   # Integration tests against live PostgreSQL
```

---

## Full Docker Compose Deployment

To build and run PostgreSQL + Backend + Frontend together in containers:

```bash
docker compose up -d --build
```

Then seed demo data inside the backend container (optional):

```bash
docker compose exec backend npx prisma db seed
```
