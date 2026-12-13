import { LeadStatus } from '@prisma/client';
import { z } from 'zod';
import { listQuerySchema } from './common.validator.js';

export const listCompaniesQuerySchema = listQuerySchema.extend({
  country: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  industry: z.string().max(80).optional(),
  businessCategory: z.string().max(60).optional(),
  status: z.nativeEnum(LeadStatus).optional(),
});

export const createCompanySchema = z.object({
  name: z.string().min(2).max(160),
  domain: z.string().min(3).max(160),
  websiteUrl: z.string().url(),
  industry: z.string().min(2).max(100),
  subIndustry: z.string().max(100).optional(),
  country: z.string().min(2).max(80),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  employeeRange: z.string().max(40).optional(),
  description: z.string().max(1000).optional(),
  publicEmail: z.string().email().optional().or(z.literal('')),
  publicPhone: z.string().max(40).optional(),
  linkedinUrl: z.string().url().optional().or(z.literal('')),
  socialLinks: z.record(z.string()).optional(),
  developmentOpportunities: z.array(z.string().max(200)).optional(),
});

export const updateCompanySchema = createCompanySchema.partial();
