import type { Request, Response } from 'express';
import { contactVerificationService } from '../services/contact-verification.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import {
  verificationHistoryQuerySchema,
  verificationStatsQuerySchema,
} from '../validators/contact-verification.validator.js';

export const contactVerificationController = {
  getProviders(_req: Request, res: Response) {
    sendSuccess(res, contactVerificationService.getProviders());
  },

  async verifyOne(req: Request, res: Response) {
    const result = await contactVerificationService.verifyContact(
      String(req.params.id),
      req.body,
      req.user?.id
    );
    sendSuccess(res, result);
  },

  async verifyBulk(req: Request, res: Response) {
    const result = await contactVerificationService.verifyBulk(req.body, {}, req.user?.id);
    sendSuccess(res, result);
  },

  async getStats(req: Request, res: Response) {
    const parsed = verificationStatsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const stats = await contactVerificationService.getStats(parsed.data.companyId);
    sendSuccess(res, stats);
  },

  async getHistory(req: Request, res: Response) {
    const parsed = verificationHistoryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const items = await contactVerificationService.listHistory(parsed.data);
    sendSuccess(res, { items });
  },
};
