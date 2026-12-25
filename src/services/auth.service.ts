import type { UserRole, UserSession } from "@/stores/auth.store";
import {
  hashMockPassword,
  userAccountService,
} from "@/modules/user-account/user-account.service";
import type { UserAccount } from "@/modules/user-account/user-account.types";
import { apiClient, withApiFallback } from "@/services/api";
import { getStoredAvatar } from "@/lib/profile-avatar";

export interface CredentialCheckResult {
  status: "INVALID" | "NEED_SETUP_2FA" | "NEED_VERIFY_2FA";
  session?: UserSession;
  message?: string;
}

const accountToSession = (account: UserAccount): UserSession => ({
  id: account.id,
  username: account.username,
  name: account.name,
  role: account.role as UserRole,
  email: account.email,
  pegawaiId: account.pegawaiId,
  avatar: account.avatar ?? getStoredAvatar(account.id, account.pegawaiId),
  totpSecret: account.totpSecret,
  isTotpActive: account.isTotpActive,
});

export class AuthService {
  static resolvePersistedSession(user: UserSession): UserSession | null {
    const account =
      userAccountService.findById(user.id) ??
      userAccountService.findByUsername(user.username);

    // Jika akun belum tersimpan di local storage (misal di perangkat baru), pertahankan sesi aktif
    if (!account) return user;

    if (!userAccountService.canLogin(account)) return null;
    return accountToSession(account);
  }

  static async checkCredentials(
    username: string,
    password: string,
  ): Promise<CredentialCheckResult> {
    const session = await AuthService.login(username, password);
    if (!session) {
      return {
        status: "INVALID",
        message:
          "Username atau kata sandi tidak valid, atau akun telah dinonaktifkan.",
      };
    }

    const localAcc =
      userAccountService.findById(session.id) ??
      userAccountService.findByUsername(session.username);

    const isTotpActive =
      Boolean(session.isTotpActive) || Boolean(localAcc?.isTotpActive);
    const totpSecret = session.totpSecret || localAcc?.totpSecret;

    if (isTotpActive && totpSecret) {
      return {
        status: "NEED_VERIFY_2FA",
        session: { ...session, totpSecret, isTotpActive: true },
      };
    }

    return {
      status: "NEED_SETUP_2FA",
      session: { ...session, totpSecret: "", isTotpActive: false },
    };
  }

  static async login(
    username: string,
    password: string,
  ): Promise<UserSession | null> {
    return withApiFallback(
      async () => {
        try {
          const res = await apiClient.post<Record<string, unknown>>("/api/v1/auth/login", {
            username,
            password,
          });
          const rawData = (res.data || res) as Record<string, unknown>;
          const userObj = ((rawData.user || res.user || rawData) as Record<string, unknown>) || {};
          const accountId = String(userObj.id || userObj.userId || "");
          const session: UserSession = {
            id: accountId || (username.toLowerCase() === "admin" ? "user-admin" : `user-${username}`),
            username: String(userObj.username || username),
            name: String(userObj.name || username),
            role: (userObj.role as UserRole) || (username.toLowerCase() === "admin" ? "Administrator" : "Pegawai"),
            email: String(userObj.email || ""),
            pegawaiId: userObj.pegawaiId || userObj.pegawai_id ? String(userObj.pegawaiId || userObj.pegawai_id) : undefined,
            avatar:
              typeof (userObj.avatarUrl || userObj.avatar_url || userObj.avatar) ===
                "string" &&
              String(userObj.avatarUrl || userObj.avatar_url || userObj.avatar).trim()
                ? String(userObj.avatarUrl || userObj.avatar_url || userObj.avatar).trim()
                : getStoredAvatar(
                    accountId ||
                      (username.toLowerCase() === "admin"
                        ? "user-admin"
                        : `user-${username}`),
                    userObj.pegawaiId || userObj.pegawai_id
                      ? String(userObj.pegawaiId || userObj.pegawai_id)
                      : undefined,
                  ),
            totpSecret: userObj.totpSecret || userObj.totp_secret ? String(userObj.totpSecret || userObj.totp_secret) : undefined,
            isTotpActive: userObj.isTotpActive === true || userObj.is_totp_active === 1 || userObj.is_totp_active === "true",
          };

          if (typeof window !== "undefined") {
            try {
              const currentAccounts = userAccountService.getAll();
              if (!currentAccounts.some((a) => a.id === session.id || a.username.toLowerCase() === session.username.toLowerCase())) {
                userAccountService.saveAccounts([
                  ...currentAccounts,
                  {
                    id: session.id,
                    username: session.username,
                    name: session.name,
                    email: session.email,
                    role: session.role,
                    pegawaiId: session.pegawaiId,
                    passwordHash: "",
                    isActive: true,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  },
                ]);
              }
            } catch {
              // ignore
            }
          }

          return session;
        } catch {
          // Fallback ke endpoint /api/v1/akun-pengguna
          const accounts = await apiClient.get<UserAccount[] | { data?: UserAccount[] }>(
            "/api/v1/akun-pengguna",
            { username, limit: 100 },
          );
          const list = Array.isArray(accounts) ? accounts : accounts.data || [];
          const passwordHash = await hashMockPassword(password);
          const matched = list.find(
            (acc) =>
              acc.username.toLowerCase() === username.toLowerCase() &&
              (acc.passwordHash === passwordHash || (acc as unknown as Record<string, unknown>).password_hash === passwordHash),
          );
          if (matched && userAccountService.canLogin(matched)) {
            return accountToSession(matched);
          }
          throw new Error("Kredensial tidak valid");
        }
      },
      async () => {
        const account = userAccountService.findByUsername(username);
        const passwordHash = await hashMockPassword(password);

        if (!account || account.passwordHash !== passwordHash) return null;
        if (!userAccountService.canLogin(account)) return null;

        return accountToSession(account);
      },
    );
  }

  static async getMe(): Promise<UserSession | null> {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<Record<string, unknown>>("/api/v1/auth/me");
        const rawData = (res.data || res) as Record<string, unknown>;
        const userObj = ((rawData.user || res.user || rawData) as Record<string, unknown>) || {};
        return {
          id: String(userObj.id || ""),
          username: String(userObj.username || ""),
          name: String(userObj.name || ""),
          role: (userObj.role as UserRole) || "Pegawai",
          email: String(userObj.email || ""),
          pegawaiId: userObj.pegawaiId || userObj.pegawai_id ? String(userObj.pegawaiId || userObj.pegawai_id) : undefined,
          avatar:
            userObj.avatarUrl || userObj.avatar_url || userObj.avatar
              ? String(userObj.avatarUrl || userObj.avatar_url || userObj.avatar)
              : undefined,
        };
      },
      () => null,
    );
  }

  static async changePassword(
    userId: string,
    oldPassword: string,
    newPassword: string,
  ): Promise<boolean> {
    const targetUserId =
      userId === "user-admin" ||
      userId.startsWith("user-17") ||
      !userId ||
      userId === "undefined"
        ? "user-admin"
        : userId;

    try {
      await apiClient.put(
        "/api/v1/auth/change-password",
        {
          userId: targetUserId,
          oldPassword,
          newPassword,
        },
        { skipTransform: true },
      );

      const newHash = await hashMockPassword(newPassword);
      try {
        await apiClient.put(`/api/v1/akun-pengguna/${targetUserId}`, {
          password_hash: newHash,
        });
      } catch {
        // ignore
      }

      const account = userAccountService.findById(targetUserId);
      if (account) {
        userAccountService.update(targetUserId, {
          username: account.username,
          email: account.email,
          isActive: account.isActive,
          newPassword,
        });
      } else {
        userAccountService.update(targetUserId, {
          newPassword,
        });
      }

      return true;
    } catch (err: unknown) {
      const isNetworkError =
        err instanceof Error &&
        (err.message.includes("Network") ||
          err.message.includes("Failed to fetch") ||
          (err as { status?: number }).status === 0);

      if (isNetworkError) {
        const account = userAccountService.findById(targetUserId);
        if (!account) return false;
        const oldHash = await hashMockPassword(oldPassword);
        if (account.passwordHash !== oldHash) return false;
        await userAccountService.update(targetUserId, {
          username: account.username,
          email: account.email,
          isActive: account.isActive,
          newPassword,
        });
        return true;
      }

      throw err;
    }
  }

  static async logout(): Promise<boolean> {
    return true;
  }
}
