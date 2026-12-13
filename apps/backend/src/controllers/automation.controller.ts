import type { Request, Response } from 'express';
import { automationService } from '../services/automation.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listAutomationJobsQuerySchema } from '../validators/automation.validator.js';

export const automationController = {
  async getStats(_req: Request, res: Response) {
    const stats = await automationService.getDashboardStats();
    sendSuccess(res, stats);
  },

  async getHealth(_req: Request, res: Response) {
    const health = await automationService.getWorkerHealth();
    sendSuccess(res, health);
  },

  async listJobs(req: Request, res: Response) {
    const parsed = listAutomationJobsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const items = await automationService.listJobs(parsed.data);
    sendSuccess(res, { items });
  },

  async enqueueJob(req: Request, res: Response) {
    const job = await automationService.enqueueJob(req.body, req.user?.id);
    sendSuccess(res, job, 201);
  },

  async cancelJob(req: Request, res: Response) {
    const cancelled = await automationService.cancelJob(String(req.params.id), req.user?.id);
    sendSuccess(res, cancelled);
  },

  async getJobLogs(req: Request, res: Response) {
    const items = await automationService.getJobLogs(String(req.params.id));
    sendSuccess(res, { items });
  },

  async listRules(_req: Request, res: Response) {
    const items = await automationService.listRules();
    sendSuccess(res, { items });
  },

  async upsertRule(req: Request, res: Response) {
    const rule = await automationService.upsertRule(req.body, req.user?.id);
    sendSuccess(res, rule, 201);
  },

  async toggleRule(req: Request, res: Response) {
    const rule = await automationService.toggleRule(
      String(req.params.id),
      Boolean(req.body.enabled),
      req.user?.id
    );
    sendSuccess(res, rule);
  },
};
