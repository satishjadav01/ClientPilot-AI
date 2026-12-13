import { LeadSourceType, LeadStatus } from '@prisma/client';
import { z } from 'zod';
import { listQuerySchema } from './common.validator.js';

export const listLeadsQuerySchema = listQuerySchema.extend({
  status: z.nativeEnum(LeadStatus).optional(),
  sourceType: z.nativeEnum(LeadSourceType).optional(),
  country: z.string().max(80).optional(),
  industry: z.string().max(80).optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  maxScore: z.coerce.number().int().min(0).max(100).optional(),
  priorityCategory: z
    .enum(['HIGH_PRIORITY', 'MEDIUM_PRIORITY', 'LOW_PRIORITY', 'RESEARCH_REQUIRED'])
    .optional(),
});

export const createLeadSchema = z.object({
  companyId: z.string().min(1),
  sourceId: z.string().min(1),
  sourceType: z.nativeEnum(LeadSourceType),
  country: z.string().min(2).max(80),
  city: z.string().max(80).optional(),
  industry: z.string().min(2).max(100),
  notes: z.string().max(1000).optional(),
});

export const createManualLeadSchema = z.object({
  companyName: z.string().min(2).max(160),
  websiteUrl: z.string().url(),
  industry: z.string().min(2).max(100),
  country: z.string().min(2).max(80),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  employeeRange: z.string().max(40).optional(),
  description: z.string().max(1000).optional(),
  publicEmail: z.string().email().optional().or(z.literal('')),
  publicPhone: z.string().max(40).optional(),
  linkedinUrl: z.string().url().optional().or(z.literal('')),
  contactName: z.string().max(120).optional(),
  contactEmail: z.string().email().optional().or(z.literal('')),
  notes: z.string().max(1000).optional(),
});

export const updateLeadSchema = z.object({
  status: z.nativeEnum(LeadStatus).optional(),
  notes: z.string().max(1000).optional(),
});
