import type { Request, Response } from 'express';
import { activityService } from '../services/activity.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const activityController = {
  async list(req: Request, res: Response) {
    const result = await activityService.list({
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      entityType: typeof req.query.entityType === 'string' ? req.query.entityType : undefined,
      entityId: typeof req.query.entityId === 'string' ? req.query.entityId : undefined,
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
    });
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },
};
