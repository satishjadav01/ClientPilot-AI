import type { Request, Response } from 'express';
import { clientSyncService } from '../services/client-sync.service.js';
import { sendSuccess } from '../utils/api-response.js';

export const syncController = {
  async runSync(req: Request, res: Response) {
    const result = await clientSyncService.runSync(
      { ...req.body, triggerType: 'MANUAL' },
      req.user?.id
    );
    sendSuccess(res, result, 201);
  },

  async getStats(_req: Request, res: Response) {
    const stats = await clientSyncService.getStats();
    sendSuccess(res, stats);
  },

  async listRuns(_req: Request, res: Response) {
    const items = await clientSyncService.listRuns();
    sendSuccess(res, { items });
  },

  async listFailed(_req: Request, res: Response) {
    const items = await clientSyncService.listFailedRecords(true);
    sendSuccess(res, { items });
  },

  async retryFailed(req: Request, res: Response) {
    const result = await clientSyncService.retryFailedRecord(
      String(req.params.id),
      req.user?.id
    );
    sendSuccess(res, result);
  },

  async getQuotas(_req: Request, res: Response) {
    const items = await clientSyncService.getQuotas();
    sendSuccess(res, { items });
  },

  async updateQuota(req: Request, res: Response) {
    const updated = await clientSyncService.updateQuota(
      String(req.params.providerCode),
      req.body.dailyLimit
    );
    sendSuccess(res, updated);
  },
};
