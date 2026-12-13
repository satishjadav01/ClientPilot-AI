import type { Request, Response } from 'express';
import { aiAnalysisService } from '../services/ai-analysis.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const aiAnalysisController = {
  async listAudits(req: Request, res: Response) {
    const result = await aiAnalysisService.listAudits({
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      companyId: typeof req.query.companyId === 'string' ? req.query.companyId : undefined,
    });
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async runWebsiteAudit(req: Request, res: Response) {
    const audit = await aiAnalysisService.runWebsiteAudit(req.body, req.user?.id);
    sendSuccess(res, audit, 201);
  },

  async scoreLead(req: Request, res: Response) {
    const score = await aiAnalysisService.scoreLead(req.body, req.user?.id);
    sendSuccess(res, score, 201);
  },
};
