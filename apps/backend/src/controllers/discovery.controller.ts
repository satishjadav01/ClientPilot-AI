import { SUPPORTED_COUNTRIES, type BusinessCategory } from '@clientpilot/shared';
import type { Request, Response } from 'express';
import { discoveryEngineService } from '../services/discovery-engine.service.js';
import { keywordService } from '../services/keyword.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const discoveryController = {
  async markets(_req: Request, res: Response) {
    sendSuccess(res, SUPPORTED_COUNTRIES);
  },

  async countryStats(_req: Request, res: Response) {
    const stats = await discoveryEngineService.getCountryStats();
    sendSuccess(res, stats);
  },

  async runDiscovery(req: Request, res: Response) {
    const result = await discoveryEngineService.runDiscovery(req.user!.id, req.body);
    sendSuccess(res, result, 201);
  },

  async history(req: Request, res: Response) {
    const items = await discoveryEngineService.getHistory(req.user!.id, {
      country: typeof req.query.country === 'string' ? req.query.country : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      businessCategory:
        typeof req.query.businessCategory === 'string'
          ? (req.query.businessCategory as BusinessCategory)
          : undefined,
    });
    sendSuccess(res, items);
  },

  async listKeywords(req: Request, res: Response) {
    const items = await keywordService.list(req.user!.id);
    sendSuccess(res, items);
  },

  async createKeyword(req: Request, res: Response) {
    const created = await keywordService.create(req.user!.id, req.body);
    sendSuccess(res, created, 201);
  },

  async toggleKeyword(req: Request, res: Response) {
    const updated = await keywordService.toggle(
      String(req.params.id),
      req.user!.id,
      Boolean(req.body.isActive)
    );
    sendSuccess(res, updated);
  },

  async deleteKeyword(req: Request, res: Response) {
    await keywordService.remove(String(req.params.id), req.user!.id);
    sendSuccess(res, { message: 'Keyword removed.' });
  },
};
