import { z } from 'zod';
import { listQuerySchema } from './common.validator.js';

const FREELANCE_CATEGORY_VALUES = [
  'REACT_JS',
  'NEXT_JS',
  'NODE_JS',
  'MERN_STACK',
  'FULL_STACK',
  'WEBSITE_DEV',
  'WEBSITE_REDESIGN',
  'DATABASE_DEV',
  'ADMIN_DASHBOARD',
  'SAAS_APP',
] as const;

export const discoverFreelanceSchema = z.object({
  category: z.enum(FREELANCE_CATEGORY_VALUES),
  platform: z
    .enum(['remotive', 'arbeitnow', 'google_cse', 'bing_search', 'brave_search'])
    .optional()
    .default('remotive'),
  keywords: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(25).optional().default(15),
});

export const updateSkillsSchema = z.object({
  skills: z.array(z.string().min(1).max(40)).min(1).max(30),
  preferredCategories: z.array(z.enum(FREELANCE_CATEGORY_VALUES)).optional().default([]),
});

export const listFreelanceOpportunitiesSchema = listQuerySchema.extend({
  category: z.enum(FREELANCE_CATEGORY_VALUES).optional(),
  sourcePlatform: z.string().max(60).optional(),
  minMatchScore: z.coerce.number().int().min(0).max(100).optional(),
});
