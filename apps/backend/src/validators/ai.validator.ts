import { z } from 'zod';

export const triggerAuditSchema = z.object({
  companyId: z.string().min(1),
  url: z.string().url().optional(),
  discoveryJobId: z.string().optional(),
});

export const triggerScoreSchema = z.object({
  leadId: z.string().min(1),
  requirementId: z.string().optional(),
});
