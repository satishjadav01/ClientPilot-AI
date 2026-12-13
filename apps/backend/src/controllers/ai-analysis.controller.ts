import type { Request, Response } from 'express';
import { aiAnalysisService } from '../services/ai-analysis.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listAuditsQuerySchema } from '../validators/ai.validator.js';

export const aiAnalysisController = {
  async listAudits(req: Request, res: Response) {
    const parsed = listAuditsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await aiAnalysisService.listAudits(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async getAuditById(req: Request, res: Response) {
    const audit = await aiAnalysisService.getAuditById(String(req.params.id));
    sendSuccess(res, audit);
  },

  async getAuditStats(_req: Request, res: Response) {
    const stats = await aiAnalysisService.getAuditStats();
    sendSuccess(res, stats);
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
