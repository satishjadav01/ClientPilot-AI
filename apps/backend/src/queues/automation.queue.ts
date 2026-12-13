import { Queue } from 'bullmq';
import { QUEUE_NAMES, type AutomationWorkerType } from '@clientpilot/shared';
import { bullmqConnection } from './discovery.queue.js';

export interface AutomationJobPayload {
  automationJobId: string;
  workerType: AutomationWorkerType;
  payload: Record<string, unknown>;
  ruleId?: string;
}

export const automationQueue = new Queue<AutomationJobPayload>(QUEUE_NAMES.AUTOMATION, {
  connection: bullmqConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 200,
    removeOnFail: 200,
  },
});

export const automationDlq = new Queue<AutomationJobPayload & { failedReason: string }>(
  QUEUE_NAMES.AUTOMATION_DLQ,
  {
    connection: bullmqConnection,
    defaultJobOptions: {
      removeOnComplete: 500,
      removeOnFail: 500,
    },
  }
);
