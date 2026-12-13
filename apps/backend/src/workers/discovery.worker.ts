import { Worker, type Job } from 'bullmq';
import { AgentStatus, JobStatus } from '@prisma/client';
import { QUEUE_NAMES } from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { bullmqConnection } from '../queues/discovery.queue.js';

interface DiscoveryJobData {
  discoveryJobId: string;
  requirementId: string;
}

export function startDiscoveryWorker(): Worker<DiscoveryJobData> {
  const worker = new Worker<DiscoveryJobData>(
    QUEUE_NAMES.LEAD_DISCOVERY,
    async (job: Job<DiscoveryJobData>) => {
      const { discoveryJobId } = job.data;
      const startedAt = new Date();

      await prisma.discoveryJob.update({
        where: { id: discoveryJobId },
        data: { status: JobStatus.RUNNING, startedAt },
      });

      const execution = await prisma.agentExecution.create({
        data: {
          discoveryJobId,
          agentName: 'discovery-orchestrator',
          taskType: 'LEAD_DISCOVERY',
          status: AgentStatus.RUNNING,
          inputSummary: { discoveryJobId },
        },
      });

      try {
        await prisma.agentExecution.update({
          where: { id: execution.id },
          data: {
            status: AgentStatus.SUCCEEDED,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
            outputSummary: { message: 'Discovery pipeline ready; awaiting external source connectors.' },
          },
        });

        await prisma.discoveryJob.update({
          where: { id: discoveryJobId },
          data: {
            status: JobStatus.COMPLETED,
            completedAt: new Date(),
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Discovery worker failed';
        await prisma.agentExecution.update({
          where: { id: execution.id },
          data: {
            status: AgentStatus.FAILED,
            completedAt: new Date(),
            errorMessage: message,
          },
        });
        await prisma.discoveryJob.update({
          where: { id: discoveryJobId },
          data: {
            status: JobStatus.FAILED,
            completedAt: new Date(),
            errorMessage: message,
          },
        });
        throw err;
      }
    },
    {
      connection: bullmqConnection,
      concurrency: 2,
    }
  );

  worker.on('error', (err) => {
    console.warn(`[Worker] BullMQ discovery worker warning: ${err.message}`);
  });

  return worker;
}
