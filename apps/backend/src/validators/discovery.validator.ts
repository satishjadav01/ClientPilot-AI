import { z } from 'zod';

const BUSINESS_CATEGORY_VALUES = [
  'SMALL_BUSINESS',
  'MEDIUM_BUSINESS',
  'STARTUP',
  'DIGITAL_AGENCY',
  'ECOMMERCE',
  'HEALTHCARE',
  'EDUCATION',
  'REAL_ESTATE',
  'RESTAURANT_HOSPITALITY',
  'TECHNOLOGY',
] as const;

export const runCompanyDiscoverySchema = z.object({
  keyword: z.string().min(2).max(160),
  businessCategory: z.enum(BUSINESS_CATEGORY_VALUES),
  country: z.string().min(2).max(80),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  industry: z.string().min(2).max(100),
  provider: z
    .enum(['osm', 'google_places', 'google_cse', 'bing_search', 'brave_search'])
    .optional()
    .default('osm'),
  limit: z.coerce.number().int().min(1).max(20).optional().default(10),
});

export const createKeywordSchema = z.object({
  keyword: z.string().min(2).max(120),
  businessCategory: z.enum(BUSINESS_CATEGORY_VALUES).optional(),
  country: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  industry: z.string().max(100).optional(),
});

export const toggleKeywordSchema = z.object({
  isActive: z.boolean(),
});
