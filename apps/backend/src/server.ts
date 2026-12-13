import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { leadDiscoveryQueue } from './queues/discovery.queue.js';
import { agentOrchestrationQueue } from './queues/agent.queue.js';
import { automationDlq, automationQueue } from './queues/automation.queue.js';
import { startAgentWorker } from './workers/agent.worker.js';
import { startAutomationWorker } from './workers/automation.worker.js';
import { startDiscoveryWorker } from './workers/discovery.worker.js';

const app = createApp();
const worker = startDiscoveryWorker();
const agentWorker = startAgentWorker();
const automationWorker = startAutomationWorker();

const server = app.listen(env.PORT, () => {
  console.log(`[Backend] ClientPilot AI API listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`[Backend] Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await Promise.allSettled([
      worker.close(),
      agentWorker.close(),
      automationWorker.close(),
      leadDiscoveryQueue.close(),
      agentOrchestrationQueue.close(),
      automationQueue.close(),
      automationDlq.close(),
      redis.quit(),
      prisma.$disconnect(),
    ]);
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
