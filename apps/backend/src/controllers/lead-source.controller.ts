import type { Request, Response } from 'express';
import { leadSourceService } from '../services/lead-source.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const leadSourceController = {
  async list(_req: Request, res: Response) {
    const sources = await leadSourceService.list();
    sendSuccess(res, sources);
  },

  async create(req: Request, res: Response) {
    const source = await leadSourceService.create(req.body);
    sendSuccess(res, source, 201);
  },

  async update(req: Request, res: Response) {
    const updated = await leadSourceService.update(String(req.params.id), req.body);
    sendSuccess(res, updated);
  },
};
