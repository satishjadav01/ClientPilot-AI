import { Router } from 'express';
import { aiAnalysisController } from '../controllers/ai-analysis.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { triggerAuditSchema } from '../validators/ai.validator.js';

export const websiteAuditsRouter = Router();

websiteAuditsRouter.get('/', asyncHandler(aiAnalysisController.listAudits));
websiteAuditsRouter.post(
  '/',
  validateBody(triggerAuditSchema),
  asyncHandler(aiAnalysisController.runWebsiteAudit)
);
