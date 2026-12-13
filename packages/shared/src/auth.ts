export type AuthRole = 'SUPER_ADMIN' | 'ADMIN' | 'USER';

export interface AuthUserDTO {
  id: string;
  email: string;
  displayName: string;
  role: AuthRole;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface AuthSessionDTO {
  id: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  expiresAt: string;
  createdAt: string;
  isCurrent?: boolean;
}

export interface AuthResponse {
  user: AuthUserDTO;
  accessToken: string;
  refreshToken?: string;
}
