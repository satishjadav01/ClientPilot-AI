import { AuditStatus } from '@prisma/client';
import { z } from 'zod';
import { listQuerySchema } from './common.validator.js';

export const listAuditsQuerySchema = listQuerySchema.extend({
  companyId: z.string().optional(),
  status: z.nativeEnum(AuditStatus).optional(),
});

export const triggerAuditSchema = z.object({
  companyId: z.string().min(1),
  url: z.string().url().optional(),
  discoveryJobId: z.string().optional(),
  captureScreenshot: z.boolean().default(true),
});

export const triggerScoreSchema = z.object({
  leadId: z.string().min(1),
  requirementId: z.string().optional(),
});
