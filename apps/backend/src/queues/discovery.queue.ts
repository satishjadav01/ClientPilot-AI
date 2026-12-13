import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@clientpilot/shared';
import { env } from '../config/env.js';

const redisUrl = new URL(env.REDIS_URL);

export const bullmqConnection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port) || 6379,
  password: redisUrl.password || undefined,
  maxRetriesPerRequest: null,
};

export const leadDiscoveryQueue = new Queue(QUEUE_NAMES.LEAD_DISCOVERY, {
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
});
