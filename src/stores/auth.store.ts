import { create } from "zustand";
import { persist } from "zustand/middleware";
import { AuthService } from "@/services/auth.service";
import { useActivityStore } from "@/stores/activity.store";

export type UserRole =
  "Administrator" | "Supervisor" | "Pegawai" | "Sub Bagian Keuangan";

export interface UserSession {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  email: string;
  pegawaiId?: string;
  avatar?: string;
  totpSecret?: string;
  isTotpActive?: boolean;
}

interface AuthState {
  user: UserSession | null;
  isAuthenticated: boolean;
  hasHydrated: boolean;
  setHasHydrated: (val: boolean) => void;
  login: (username: string, password: string) => Promise<boolean>;
  setSession: (session: UserSession) => void;
  logout: () => void;
  updateProfile: (name: string, email: string, avatar?: string | null) => void;
  refreshUserFromMaster: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      hasHydrated: false,
      setHasHydrated: (hasHydrated: boolean) => set({ hasHydrated }),
      setSession: (userSession: UserSession) => {
        set({ user: userSession, isAuthenticated: true, hasHydrated: true });
        useActivityStore.getState().add({
          action: "Login",
          module: "Autentikasi",
          description: "Pengguna masuk ke ESPINAS dengan Google Authenticator",
          user: userSession.name,
        });
        if (typeof document !== "undefined") {
          document.cookie =
            "simpenas_session=true; path=/; max-age=86400; SameSite=Lax";
        }
      },
      login: async (username: string, password: string) => {
        const userSession = await AuthService.login(username, password);
        if (userSession) {
          set({ user: userSession, isAuthenticated: true, hasHydrated: true });
          useActivityStore.getState().add({
            action: "Login",
            module: "Autentikasi",
            description: "Pengguna masuk ke ESPINAS",
            user: userSession.name,
          });
          // Set kuki sesi agar terbaca oleh Next.js Middleware
          if (typeof document !== "undefined") {
            document.cookie =
              "simpenas_session=true; path=/; max-age=86400; SameSite=Lax";
          }
          return true;
        }
        return false;
      },
      logout: () => {
        const currentUser = useAuthStore.getState().user;
        if (currentUser)
          useActivityStore.getState().add({
            action: "Logout",
            module: "Autentikasi",
            description: "Pengguna keluar dari ESPINAS",
            user: currentUser.name,
          });
        set({ user: null, isAuthenticated: false });
        // Hapus kuki sesi
        if (typeof document !== "undefined") {
          document.cookie =
            "simpenas_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; path=/";
        }
      },
      updateProfile: (name, email, avatar) =>
        set((state) => {
          if (!state.user) return state;
          const nextAvatar =
            avatar === null
              ? undefined
              : avatar !== undefined
                ? avatar
                : state.user.avatar;
          return {
            user: {
              ...state.user,
              name,
              email,
              avatar: nextAvatar,
            },
          };
        }),
      refreshUserFromMaster: () => {
        const currentUser = useAuthStore.getState().user;
        if (!currentUser) return;

        const resolvedUser = AuthService.resolvePersistedSession(currentUser);
        if (!resolvedUser) return;

        const mergedAvatar =
          resolvedUser.avatar || currentUser.avatar || undefined;
        const nextUser: UserSession = {
          ...resolvedUser,
          avatar: mergedAvatar,
        };

        const isUnchanged =
          nextUser.username === currentUser.username &&
          nextUser.name === currentUser.name &&
          nextUser.email === currentUser.email &&
          nextUser.role === currentUser.role &&
          nextUser.pegawaiId === currentUser.pegawaiId &&
          (nextUser.avatar || undefined) === (currentUser.avatar || undefined);

        if (!isUnchanged) set({ user: nextUser, isAuthenticated: true });
      },
    }),
    {
      name: "simpenas-auth-storage",
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
