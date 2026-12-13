import { Router, type Request, type Response } from 'express';
import type { DependencyHealth, HealthStatus, ServiceHealthResponse } from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { checkRedisConnection } from '../lib/redis.js';
import { env } from '../config/env.js';

export const healthRouter = Router();

async function checkPostgres(): Promise<DependencyHealth> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      name: 'postgresql',
      status: 'healthy',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      name: 'postgresql',
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : 'PostgreSQL connection failed',
    };
  }
}

async function checkRedis(): Promise<DependencyHealth> {
  const result = await checkRedisConnection();
  return {
    name: 'redis',
    status: result.ok ? 'healthy' : 'unhealthy',
    latencyMs: result.latencyMs,
    message: result.message,
  };
}

async function checkAiService(): Promise<DependencyHealth> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${env.AI_SERVICE_URL}/health`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return {
        name: 'ai-service',
        status: 'degraded',
        latencyMs: Date.now() - start,
        message: `AI service returned HTTP ${res.status}`,
      };
    }

    return {
      name: 'ai-service',
      status: 'healthy',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      name: 'ai-service',
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : 'AI service unreachable',
    };
  }
}

healthRouter.get('/', async (_req: Request, res: Response) => {
  const [postgres, redisHealth, aiService] = await Promise.all([
    checkPostgres(),
    checkRedis(),
    checkAiService(),
  ]);

  const deps = [postgres, redisHealth, aiService];
  const allHealthy = deps.every((d) => d.status === 'healthy');
  const anyHealthy = deps.some((d) => d.status === 'healthy');

  const overallStatus: HealthStatus = allHealthy
    ? 'healthy'
    : anyHealthy
      ? 'degraded'
      : 'unhealthy';

  const payload: ServiceHealthResponse = {
    service: 'backend',
    status: overallStatus,
    version: '0.1.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    dependencies: {
      postgresql: postgres,
      redis: redisHealth,
      aiService,
    },
  };

  const httpCode = overallStatus === 'unhealthy' ? 503 : 200;
  res.status(httpCode).json(payload);
});

healthRouter.get('/db', async (_req: Request, res: Response) => {
  const postgres = await checkPostgres();
  res.status(postgres.status === 'healthy' ? 200 : 503).json(postgres);
});

healthRouter.get('/redis', async (_req: Request, res: Response) => {
  const redisHealth = await checkRedis();
  res.status(redisHealth.status === 'healthy' ? 200 : 503).json(redisHealth);
});

healthRouter.get('/ai', async (_req: Request, res: Response) => {
  const aiService = await checkAiService();
  res.status(aiService.status === 'healthy' ? 200 : 503).json(aiService);
});
