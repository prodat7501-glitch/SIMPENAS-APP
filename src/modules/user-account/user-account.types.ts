import type { UserRole } from "@/stores/auth.store";

export interface UserAccount {
  id: string;
  pegawaiId?: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  passwordHash: string;
  isActive: boolean;
  totpSecret?: string;
  isTotpActive?: boolean;
  createdAt: string;
  updatedAt: string;
}

