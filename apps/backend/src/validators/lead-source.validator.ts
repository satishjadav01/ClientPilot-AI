import { LeadSourceType } from '@prisma/client';
import { z } from 'zod';

export const createLeadSourceSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(60).regex(/^[a-z0-9_]+$/),
  sourceType: z.nativeEnum(LeadSourceType),
  baseUrl: z.string().url().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateLeadSourceSchema = createLeadSourceSchema.partial();
