import { Router } from 'express';
import { aiAnalysisController } from '../controllers/ai-analysis.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { triggerAuditSchema } from '../validators/ai.validator.js';

export const websiteAuditsRouter = Router();

websiteAuditsRouter.get(
  '/',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(aiAnalysisController.listAudits)
);
websiteAuditsRouter.get(
  '/stats',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(aiAnalysisController.getAuditStats)
);
websiteAuditsRouter.get(
  '/:id',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(aiAnalysisController.getAuditById)
);
websiteAuditsRouter.post(
  '/',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(triggerAuditSchema),
  asyncHandler(aiAnalysisController.runWebsiteAudit)
);
