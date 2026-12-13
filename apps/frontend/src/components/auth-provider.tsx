'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthResponse, AuthUserDTO } from '@clientpilot/shared';

interface AuthContextValue {
  user: AuthUserDTO | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (
    email: string,
    displayName: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  setUser: React.Dispatch<React.SetStateAction<AuthUserDTO | null>>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        setUser(null);
        setAccessToken(null);
        return null;
      }
      const json = (await res.json()) as { success?: boolean; data?: AuthResponse };
      if (json.success && json.data) {
        setUser(json.data.user);
        setAccessToken(json.data.accessToken);
        return json.data.accessToken;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      await refreshSession();
      if (active) setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: AuthResponse;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        return { ok: false, error: json.error ?? 'Login failed.' };
      }
      setUser(json.data.user);
      setAccessToken(json.data.accessToken);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Authentication service is unreachable.' };
    }
  }, []);

  const register = useCallback(
    async (email: string, displayName: string, password: string) => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email, displayName, password }),
        });
        const json = (await res.json()) as {
          success?: boolean;
          data?: AuthResponse;
          error?: string;
        };
        if (!res.ok || !json.success || !json.data) {
          return { ok: false, error: json.error ?? 'Registration failed.' };
        }
        setUser(json.data.user);
        setAccessToken(json.data.accessToken);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Authentication service is unreachable.' };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setUser(null);
      setAccessToken(null);
    }
  }, []);

  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (accessToken) {
        headers.set('Authorization', `Bearer ${accessToken}`);
      }

      let response = await fetch(input, { ...init, headers, credentials: 'include' });

      if (response.status === 401) {
        const nextToken = await refreshSession();
        if (nextToken) {
          headers.set('Authorization', `Bearer ${nextToken}`);
          response = await fetch(input, { ...init, headers, credentials: 'include' });
        }
      }

      return response;
    },
    [accessToken, refreshSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        loading,
        login,
        register,
        logout,
        refreshSession,
        setUser,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
