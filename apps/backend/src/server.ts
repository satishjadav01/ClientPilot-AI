import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { leadDiscoveryQueue } from './queues/discovery.queue.js';
import { startDiscoveryWorker } from './workers/discovery.worker.js';

const app = createApp();
const worker = startDiscoveryWorker();

const server = app.listen(env.PORT, () => {
  console.log(`[Backend] ClientPilot AI API listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`[Backend] Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await Promise.allSettled([
      worker.close(),
      leadDiscoveryQueue.close(),
      redis.quit(),
      prisma.$disconnect(),
    ]);
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
