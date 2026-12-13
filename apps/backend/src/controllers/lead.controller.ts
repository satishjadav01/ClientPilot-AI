import type { Request, Response } from 'express';
import { leadService } from '../services/lead.service.js';
import { recommendationService } from '../services/recommendation.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listLeadsQuerySchema } from '../validators/lead.validator.js';

export const leadController = {
  async list(req: Request, res: Response) {
    const parsed = listLeadsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await leadService.list(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async exportCsv(req: Request, res: Response) {
    const parsed = listLeadsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const csv = await leadService.exportCsv(parsed.data);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="clientpilot-leads.csv"');
    res.status(200).send(csv);
  },

  async createManual(req: Request, res: Response) {
    const result = await leadService.createManualLead(req.body, req.user!.id);
    sendSuccess(res, result, 201);
  },

  async getById(req: Request, res: Response) {
    const lead = await leadService.getById(String(req.params.id));
    sendSuccess(res, lead);
  },

  async create(req: Request, res: Response) {
    const lead = await leadService.create(req.body, req.user?.id);
    sendSuccess(res, lead, 201);
  },

  async update(req: Request, res: Response) {
    const updated = await leadService.update(String(req.params.id), req.body, req.user?.id);
    sendSuccess(res, updated);
  },

  async remove(req: Request, res: Response) {
    await leadService.remove(String(req.params.id), req.user?.id);
    sendSuccess(res, { message: 'Lead deleted.' });
  },

  async generateRecommendations(req: Request, res: Response) {
    const result = await recommendationService.generateForLead(
      String(req.params.id),
      req.user?.id
    );
    sendSuccess(res, result, 201);
  },
};
