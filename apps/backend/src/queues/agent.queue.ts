import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@clientpilot/shared';
import { bullmqConnection } from './discovery.queue.js';

export interface AgentTaskPayload {
  executionId: string;
  agentType: string;
  companyId?: string;
  leadId?: string;
  discoveryJobId?: string;
  collectedData: Record<string, unknown>;
}

export const agentOrchestrationQueue = new Queue<AgentTaskPayload>(
  QUEUE_NAMES.AGENT_ORCHESTRATION,
  {
    connection: bullmqConnection,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: 100,
      removeOnFail: 200,
    },
  }
);
