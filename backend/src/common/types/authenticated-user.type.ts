import type { SystemRole } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: SystemRole;
  avatarUrl: string | null;
}
