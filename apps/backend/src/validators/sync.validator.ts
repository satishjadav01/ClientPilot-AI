import { z } from 'zod';

export const runSyncSchema = z.object({
  provider: z.enum(['osm', 'google_places']).default('osm'),
  country: z.string().min(2).max(80).default('United States'),
  industry: z.string().min(2).max(80).default('Technology'),
  keyword: z.string().min(2).max(120).default('software company'),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  companyId: z.string().min(1).optional(),
  qualifyThreshold: z.coerce.number().int().min(0).max(100).default(60),
});

export const updateQuotaSchema = z.object({
  dailyLimit: z.coerce.number().int().min(1).max(10000),
});
