import { SearchCategory } from '@prisma/client';
import { z } from 'zod';
import { listQuerySchema } from './common.validator.js';

export const executeSearchSchema = z.object({
  category: z.nativeEnum(SearchCategory),
  keywords: z.string().max(160).optional(),
  country: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  provider: z.string().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional().default(10),
});

export const listSearchResultsSchema = listQuerySchema.extend({
  category: z.nativeEnum(SearchCategory).optional(),
  providerCode: z.string().max(60).optional(),
  country: z.string().max(80).optional(),
});
