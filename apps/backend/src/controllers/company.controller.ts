import type { Request, Response } from 'express';
import { companyService } from '../services/company.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listCompaniesQuerySchema } from '../validators/company.validator.js';

export const companyController = {
  async list(req: Request, res: Response) {
    const parsed = listCompaniesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await companyService.list(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async exportCsv(req: Request, res: Response) {
    const parsed = listCompaniesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const csv = await companyService.exportCsv(parsed.data);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="clientpilot-companies.csv"');
    res.status(200).send(csv);
  },

  async getById(req: Request, res: Response) {
    const company = await companyService.getById(String(req.params.id));
    sendSuccess(res, company);
  },

  async create(req: Request, res: Response) {
    const company = await companyService.create(req.body, req.user?.id);
    sendSuccess(res, company, 201);
  },

  async update(req: Request, res: Response) {
    const updated = await companyService.update(String(req.params.id), req.body, req.user?.id);
    sendSuccess(res, updated);
  },

  async remove(req: Request, res: Response) {
    await companyService.remove(String(req.params.id), req.user?.id);
    sendSuccess(res, { message: 'Company deleted.' });
  },
};
