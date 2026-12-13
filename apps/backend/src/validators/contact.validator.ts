import { EmailType, VerificationStatus } from '@prisma/client';
import { z } from 'zod';
import { listQuerySchema } from './common.validator.js';

const optionalBooleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((v) => (typeof v === 'boolean' ? v : v === 'true'))
  .optional();

export const listContactsQuerySchema = listQuerySchema.extend({
  verificationStatus: z.nativeEnum(VerificationStatus).optional(),
  companyId: z.string().optional(),
  hasEmail: optionalBooleanQuery,
  emailType: z.nativeEnum(EmailType).optional(),
  hasPhone: optionalBooleanQuery,
  country: z.string().trim().min(1).max(100).optional(),
});

export const createContactSchema = z.object({
  companyId: z.string().min(1),
  leadId: z.string().optional(),
  displayName: z.string().min(2).max(120),
  jobTitle: z.string().max(120).optional(),
  department: z.string().max(80).optional(),
  businessEmail: z.string().email().optional(),
  workPhone: z.string().max(40).optional(),
  linkedinUrl: z.string().url().optional(),
  isPrimary: z.boolean().optional(),
});

export const updateContactSchema = createContactSchema.partial().omit({ companyId: true });
