'use client';

import { useCallback, useEffect, useState } from 'react';
import type { HealthStatus, ServiceHealthResponse } from '@clientpilot/shared';
import { RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

function statusVariant(status: HealthStatus) {
  if (status === 'healthy') return 'success';
  if (status === 'degraded') return 'warning';
  return 'destructive';
}

export function SystemHealthPanel() {
  const [data, setData] = useState<ServiceHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const json = (await res.json()) as ServiceHealthResponse;
      setData(json);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  const deps = data?.dependencies ? Object.entries(data.dependencies) : [];

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <div>
          <CardTitle className="text-lg">System Health & Dependencies</CardTitle>
          <CardDescription>
            Live status across frontend, backend API, PostgreSQL, Redis, and FastAPI AI service
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void fetchHealth()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {loading && !data ? (
          <p className="text-sm text-muted-foreground">Checking service health...</p>
        ) : !data ? (
          <p className="text-sm text-destructive">Failed to query /api/health.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {deps.map(([key, dep]) => (
              <div
                key={key}
                className="flex flex-col justify-between rounded-lg border bg-background p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium capitalize">{dep.name}</span>
                  <Badge variant={statusVariant(dep.status)}>{dep.status}</Badge>
                </div>
                <div className="mt-3 text-xs text-muted-foreground">
                  {typeof dep.latencyMs === 'number' ? `Latency: ${dep.latencyMs} ms` : null}
                  {dep.message ? <p className="mt-1 truncate text-destructive">{dep.message}</p> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
