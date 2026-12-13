import type { Request, Response } from 'express';
import { leadScoringService } from '../services/lead-scoring.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listLeadScoresQuerySchema } from '../validators/lead-scoring.validator.js';

export const leadScoringController = {
  async getWeights(_req: Request, res: Response) {
    const weights = await leadScoringService.getWeights();
    sendSuccess(res, weights);
  },

  async updateWeights(req: Request, res: Response) {
    const weights = await leadScoringService.updateWeights(req.body, req.user?.id);
    sendSuccess(res, weights);
  },

  async listScores(req: Request, res: Response) {
    const parsed = listLeadScoresQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await leadScoringService.listScores(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async scoreOne(req: Request, res: Response) {
    const scored = await leadScoringService.scoreLead(String(req.params.id), req.user?.id);
    sendSuccess(res, scored);
  },

  async recalculate(req: Request, res: Response) {
    const result = await leadScoringService.recalculateAll(req.body, req.user?.id);
    sendSuccess(res, result);
  },

  async getHistory(req: Request, res: Response) {
    const items = await leadScoringService.getHistory(String(req.params.id));
    sendSuccess(res, { items });
  },
};
