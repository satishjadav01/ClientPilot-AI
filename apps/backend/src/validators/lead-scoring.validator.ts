import { z } from 'zod';
import { listQuerySchema } from './common.validator.js';

export const PRIORITY_CATEGORIES = [
  'HIGH_PRIORITY',
  'MEDIUM_PRIORITY',
  'LOW_PRIORITY',
  'RESEARCH_REQUIRED',
] as const;

export const updateLeadScoreWeightsSchema = z
  .object({
    relevantDevelopmentRequirement: z.number().int().min(0).max(100),
    activeProjectOrHiring: z.number().int().min(0).max(100),
    businessAndServiceFit: z.number().int().min(0).max(100),
    validOfficialWebsite: z.number().int().min(0).max(100),
    verifiedBusinessEmail: z.number().int().min(0).max(100),
    availableBusinessPhone: z.number().int().min(0).max(100),
    recentOpportunitySignal: z.number().int().min(0).max(100),
  })
  .refine(
    (w) =>
      w.relevantDevelopmentRequirement +
        w.activeProjectOrHiring +
        w.businessAndServiceFit +
        w.validOfficialWebsite +
        w.verifiedBusinessEmail +
        w.availableBusinessPhone +
        w.recentOpportunitySignal ===
      100,
    { message: 'Scoring weights must sum to exactly 100.' }
  );

export const listLeadScoresQuerySchema = listQuerySchema.extend({
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  maxScore: z.coerce.number().int().min(0).max(100).optional(),
  priorityCategory: z.enum(PRIORITY_CATEGORIES).optional(),
});

export const recalculateLeadsSchema = z.object({
  leadIds: z.array(z.string().min(1)).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
