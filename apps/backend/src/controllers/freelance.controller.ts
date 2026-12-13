import type { Request, Response } from 'express';
import { freelanceService } from '../services/freelance.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listFreelanceOpportunitiesSchema } from '../validators/freelance.validator.js';

export const freelanceController = {
  async categories(_req: Request, res: Response) {
    sendSuccess(res, freelanceService.getCategories());
  },

  async getSkills(req: Request, res: Response) {
    const profile = await freelanceService.getSkillsProfile(req.user!.id);
    sendSuccess(res, profile);
  },

  async updateSkills(req: Request, res: Response) {
    const updated = await freelanceService.updateSkillsProfile(req.user!.id, req.body);
    sendSuccess(res, updated);
  },

  async discover(req: Request, res: Response) {
    const result = await freelanceService.discover(req.user!.id, req.body);
    sendSuccess(res, result, 201);
  },

  async list(req: Request, res: Response) {
    const parsed = listFreelanceOpportunitiesSchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await freelanceService.listOpportunities(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },
};
