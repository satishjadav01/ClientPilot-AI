import type { Request, Response } from 'express';
import { notificationService } from '../services/notification.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const notificationController = {
  async list(req: Request, res: Response) {
    const result = await notificationService.list(req.user!.id, {
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      isRead: typeof req.query.isRead === 'string' ? req.query.isRead : undefined,
    });
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async markRead(req: Request, res: Response) {
    const result = await notificationService.markRead(String(req.params.id), req.user!.id);
    sendSuccess(res, result);
  },

  async markAllRead(req: Request, res: Response) {
    const result = await notificationService.markAllRead(req.user!.id);
    sendSuccess(res, result);
  },
};
