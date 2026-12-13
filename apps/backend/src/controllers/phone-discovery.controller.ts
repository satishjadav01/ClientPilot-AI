import type { Request, Response } from 'express';
import { phoneDiscoveryService } from '../services/phone-discovery.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const phoneDiscoveryController = {
  async providers(_req: Request, res: Response) {
    sendSuccess(res, phoneDiscoveryService.getProviders());
  },

  async discover(req: Request, res: Response) {
    const result = await phoneDiscoveryService.discoverForCompany(req.body, req.user?.id);
    sendSuccess(res, result, 201);
  },

  async history(req: Request, res: Response) {
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : undefined;
    const items = await phoneDiscoveryService.getHistory(companyId);
    sendSuccess(res, items);
  },
};
