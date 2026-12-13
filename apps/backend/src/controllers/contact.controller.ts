import type { Request, Response } from 'express';
import { contactService } from '../services/contact.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listContactsQuerySchema } from '../validators/contact.validator.js';

export const contactController = {
  async list(req: Request, res: Response) {
    const parsed = listContactsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await contactService.list(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async getDashboardMetrics(_req: Request, res: Response) {
    const metrics = await contactService.getDashboardMetrics();
    sendSuccess(res, metrics);
  },

  async exportCsv(req: Request, res: Response) {
    const parsed = listContactsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const csv = await contactService.exportCsv(parsed.data);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="clientpilot-contacts.csv"');
    res.status(200).send(csv);
  },

  async getById(req: Request, res: Response) {
    const contact = await contactService.getById(String(req.params.id));
    sendSuccess(res, contact);
  },

  async create(req: Request, res: Response) {
    const contact = await contactService.create(req.body, req.user?.id);
    sendSuccess(res, contact, 201);
  },

  async update(req: Request, res: Response) {
    const updated = await contactService.update(String(req.params.id), req.body, req.user?.id);
    sendSuccess(res, updated);
  },

  async remove(req: Request, res: Response) {
    await contactService.remove(String(req.params.id), req.user?.id);
    sendSuccess(res, { message: 'Contact deleted.' });
  },
};
