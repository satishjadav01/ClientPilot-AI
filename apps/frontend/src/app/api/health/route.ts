import { NextResponse } from 'next/server';
import type { DependencyHealth, HealthStatus, ServiceHealthResponse } from '@clientpilot/shared';

async function probeService(name: string, url: string): Promise<{
  health: DependencyHealth;
  raw?: ServiceHealthResponse;
}> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const latencyMs = Date.now() - start;
    const body = (await response.json()) as ServiceHealthResponse;

    return {
      health: {
        name,
        status: response.ok ? body.status : 'degraded',
        latencyMs,
      },
      raw: body,
    };
  } catch (err) {
    return {
      health: {
        name,
        status: 'unhealthy',
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : `${name} unreachable`,
      },
    };
  }
}

export async function GET() {
  const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:4000';
  const aiServiceUrl = process.env.AI_SERVICE_URL ?? 'http://localhost:8000';

  const [backendProbe, aiProbe] = await Promise.all([
    probeService('backend', `${backendUrl}/health`),
    probeService('ai-service', `${aiServiceUrl}/health`),
  ]);

  const dependencies: Record<string, DependencyHealth> = {
    backend: backendProbe.health,
    aiService: aiProbe.health,
  };

  if (backendProbe.raw?.dependencies) {
    if (backendProbe.raw.dependencies.postgresql) {
      dependencies.postgresql = backendProbe.raw.dependencies.postgresql;
    }
    if (backendProbe.raw.dependencies.redis) {
      dependencies.redis = backendProbe.raw.dependencies.redis;
    }
  }

  const statuses = Object.values(dependencies).map((d) => d.status);
  const overallStatus: HealthStatus = statuses.every((s) => s === 'healthy')
    ? 'healthy'
    : statuses.some((s) => s === 'healthy')
      ? 'degraded'
      : 'unhealthy';

  const payload: ServiceHealthResponse = {
    service: 'frontend',
    status: overallStatus,
    version: '0.1.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    dependencies,
  };

  return NextResponse.json(payload, { status: 200 });
}
