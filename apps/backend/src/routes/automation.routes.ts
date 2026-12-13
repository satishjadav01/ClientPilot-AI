import { Router } from 'express';
import { automationController } from '../controllers/automation.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  enqueueAutomationJobSchema,
  toggleAutomationRuleSchema,
  upsertAutomationRuleSchema,
} from '../validators/automation.validator.js';

export const automationRouter = Router();

automationRouter.get(
  '/stats',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(automationController.getStats)
);
automationRouter.get(
  '/health',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(automationController.getHealth)
);
automationRouter.get(
  '/jobs',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(automationController.listJobs)
);
automationRouter.post(
  '/jobs',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(enqueueAutomationJobSchema),
  asyncHandler(automationController.enqueueJob)
);
automationRouter.post(
  '/jobs/:id/cancel',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(automationController.cancelJob)
);
automationRouter.get(
  '/jobs/:id/logs',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(automationController.getJobLogs)
);
automationRouter.get(
  '/rules',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(automationController.listRules)
);
automationRouter.post(
  '/rules',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(upsertAutomationRuleSchema),
  asyncHandler(automationController.upsertRule)
);
automationRouter.patch(
  '/rules/:id',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(toggleAutomationRuleSchema),
  asyncHandler(automationController.toggleRule)
);
