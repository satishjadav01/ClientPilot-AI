import { Worker, type Job } from 'bullmq';
import { AgentStatus } from '@prisma/client';
import { QUEUE_NAMES, type SpecializedAgentType } from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { bullmqConnection } from '../queues/discovery.queue.js';
import type { AgentTaskPayload } from '../queues/agent.queue.js';
import { agentOrchestratorService } from '../services/agent-orchestrator.service.js';

export function startAgentWorker(): Worker<AgentTaskPayload> {
  const worker = new Worker<AgentTaskPayload>(
    QUEUE_NAMES.AGENT_ORCHESTRATION,
    async (job: Job<AgentTaskPayload>) => {
      const { executionId, agentType, collectedData } = job.data;

      await prisma.agentExecution.update({
        where: { id: executionId },
        data: { status: AgentStatus.RUNNING },
      });

      const result = await agentOrchestratorService.runExecution({
        executionId,
        agentType: agentType as SpecializedAgentType,
        collectedData,
      });

      if (result.status === AgentStatus.FAILED) {
        throw new Error(result.errorMessage ?? 'Agent execution failed');
      }
    },
    {
      connection: bullmqConnection,
      concurrency: 3,
    }
  );

  worker.on('error', (err) => {
    console.warn(`[Worker] BullMQ agent worker warning: ${err.message}`);
  });

  return worker;
}
