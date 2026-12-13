import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,
  retryStrategy(times) {
    if (times > 3) {
      return null;
    }
    return Math.min(times * 200, 1000);
  },
});

redis.on('error', (err) => {
  if (env.NODE_ENV === 'development') {
    console.warn(`[Redis] connection warning: ${err.message}`);
  }
});

export async function checkRedisConnection(): Promise<{ ok: boolean; latencyMs: number; message?: string }> {
  const start = Date.now();
  try {
    if (redis.status === 'wait' || redis.status === 'end') {
      await redis.connect();
    }
    const pong = await redis.ping();
    return {
      ok: pong === 'PONG',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : 'Redis ping failed',
    };
  }
}
