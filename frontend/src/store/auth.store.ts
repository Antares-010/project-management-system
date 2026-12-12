import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserSummary } from '@/types/api';

interface AuthState {
  user: UserSummary | null;
  accessToken: string | null;
  refreshToken: string | null;
  activeWorkspaceId: string | null;
  setAuth: (payload: {
    user: UserSummary;
    accessToken: string;
    refreshToken: string;
  }) => void;
  setUser: (user: UserSummary) => void;
  setActiveWorkspaceId: (workspaceId: string | null) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      activeWorkspaceId: null,
      setAuth: ({ user, accessToken, refreshToken }) =>
        set({ user, accessToken, refreshToken }),
      setUser: (user) => set({ user }),
      setActiveWorkspaceId: (activeWorkspaceId) => set({ activeWorkspaceId }),
      clearAuth: () =>
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          activeWorkspaceId: null,
        }),
    }),
    {
      name: 'atlas-pms-auth',
    },
  ),
);
