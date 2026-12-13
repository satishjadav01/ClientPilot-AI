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
  '/compare',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(aiAnalysisController.compareAudits)
);
websiteAuditsRouter.get(
  '/:id',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(aiAnalysisController.getAuditById)
);
websiteAuditsRouter.get(
  '/:id/report',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(aiAnalysisController.getStructuredReport)
);
websiteAuditsRouter.get(
  '/:id/export/pdf',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(aiAnalysisController.exportAuditPdf)
);
websiteAuditsRouter.post(
  '/',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(triggerAuditSchema),
  asyncHandler(aiAnalysisController.runWebsiteAudit)
);
