import type { Request, Response } from 'express';
import { emailDiscoveryService } from '../services/email-discovery.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const emailDiscoveryController = {
  async providers(_req: Request, res: Response) {
    sendSuccess(res, emailDiscoveryService.getProviders());
  },

  async discover(req: Request, res: Response) {
    const result = await emailDiscoveryService.discoverForCompany(req.body, req.user?.id);
    sendSuccess(res, result, 201);
  },
};
