import { JobStatus } from '@prisma/client';
import { z } from 'zod';

export const AUTOMATION_WORKER_TYPES = [
  'BUSINESS_DISCOVERY',
  'FREELANCE_DISCOVERY',
  'COMPANY_ENRICHMENT',
  'EMAIL_DISCOVERY',
  'PHONE_DISCOVERY',
  'CONTACT_VERIFICATION',
  'WEBSITE_ANALYSIS',
  'AI_RESEARCH',
  'LEAD_SCORING',
  'DAILY_REPORTS',
] as const;

export const enqueueAutomationJobSchema = z.object({
  workerType: z.enum(AUTOMATION_WORKER_TYPES),
  priority: z.coerce.number().int().min(1).max(10).default(5),
  maxAttempts: z.coerce.number().int().min(1).max(5).default(3),
  backoffDelayMs: z.coerce.number().int().min(200).max(60000).default(2000),
  delaySeconds: z.coerce.number().int().min(0).max(86400).default(0),
  dedupeKey: z.string().min(1).max(160).optional(),
  payload: z.record(z.unknown()).default({}),
});

export const upsertAutomationRuleSchema = z.object({
  name: z.string().min(2).max(100),
  workerType: z.enum(AUTOMATION_WORKER_TYPES),
  cronExpression: z.string().min(5).max(60),
  enabled: z.boolean().default(true),
  priority: z.coerce.number().int().min(1).max(10).default(5),
  maxAttempts: z.coerce.number().int().min(1).max(5).default(3),
  backoffDelayMs: z.coerce.number().int().min(200).max(60000).default(2000),
  payload: z.record(z.unknown()).default({}),
});

export const toggleAutomationRuleSchema = z.object({
  enabled: z.boolean(),
});

export const listAutomationJobsQuerySchema = z.object({
  status: z.nativeEnum(JobStatus).optional(),
  workerType: z.enum(AUTOMATION_WORKER_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
