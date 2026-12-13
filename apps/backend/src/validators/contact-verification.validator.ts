import { VerificationStatus } from '@prisma/client';
import { z } from 'zod';

export const verifyContactSchema = z.object({
  targetType: z.enum(['EMAIL', 'PHONE', 'BOTH']).default('BOTH'),
  force: z.boolean().default(false),
  ttlHours: z.coerce.number().int().min(1).max(720).optional(),
});

export const bulkVerifyContactsSchema = z.object({
  contactIds: z.array(z.string().min(1)).max(200).optional(),
  companyId: z.string().min(1).optional(),
  onlyUnverified: z.boolean().default(true),
  force: z.boolean().default(false),
  targetType: z.enum(['EMAIL', 'PHONE', 'BOTH']).default('BOTH'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  ttlHours: z.coerce.number().int().min(1).max(720).optional(),
});

export const verificationStatsQuerySchema = z.object({
  companyId: z.string().min(1).optional(),
});

export const verificationHistoryQuerySchema = z.object({
  contactId: z.string().min(1).optional(),
  targetType: z.enum(['EMAIL', 'PHONE']).optional(),
  status: z.nativeEnum(VerificationStatus).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
