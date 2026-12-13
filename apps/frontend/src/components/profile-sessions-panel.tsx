'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AuthSessionDTO, AuthUserDTO } from '@clientpilot/shared';
import { Laptop, Loader2, LogOut, Shield, Trash2, User } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function ProfileSessionsPanel() {
  const { user, setUser, authFetch, logout } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [sessions, setSessions] = useState<AuthSessionDTO[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await authFetch('/api/auth/sessions');
      if (res.ok) {
        const json = (await res.json()) as { data?: AuthSessionDTO[] };
        setSessions(json.data ?? []);
      }
    } finally {
      setLoadingSessions(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (user?.displayName) setDisplayName(user.displayName);
    void loadSessions();
  }, [user?.displayName, loadSessions]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setProfileMsg(null);
    try {
      const res = await authFetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName }),
      });
      const json = (await res.json()) as { success?: boolean; data?: AuthUserDTO; error?: string };
      if (res.ok && json.success && json.data) {
        setUser(json.data);
        setProfileMsg('Profile updated.');
      } else {
        setProfileMsg(json.error ?? 'Failed to update profile.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRevokeSession(id: string) {
    const res = await authFetch(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    if (res.ok) {
      void loadSessions();
    }
  }

  async function handleLogoutAll() {
    await authFetch('/api/auth/logout-all', { method: 'POST' });
    await logout();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="h-4 w-4 text-primary" />
            Profile &amp; Role
          </CardTitle>
          <CardDescription className="text-xs">
            Manage your workspace identity and permissions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Email</label>
              <input
                disabled
                value={user?.email ?? ''}
                className="w-full rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Display Name</label>
              <input
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium">
                <Shield className="h-3.5 w-3.5 text-primary" />
                Assigned Role
              </span>
              <Badge variant="outline">{user?.role ?? 'USER'}</Badge>
            </div>

            {profileMsg ? <p className="text-xs text-muted-foreground">{profileMsg}</p> : null}

            <Button type="submit" size="sm" disabled={saving} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save Profile
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Laptop className="h-4 w-4 text-primary" />
              Active Sessions
            </CardTitle>
            <CardDescription className="text-xs">
              Refresh token sessions linked to your account
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void handleLogoutAll()} className="gap-1.5">
            <LogOut className="h-3.5 w-3.5" />
            Sign Out All
          </Button>
        </CardHeader>
        <CardContent>
          {loadingSessions ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active sessions found.</p>
          ) : (
            <div className="space-y-2.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">
                        {s.userAgent?.slice(0, 48) ?? 'Browser / API Session'}
                      </span>
                      {s.isCurrent ? <Badge variant="success">Current</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      Expires {new Date(s.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevokeSession(s.id)}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-destructive"
                    title="Revoke session"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
