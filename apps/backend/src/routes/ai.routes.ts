import { Router } from 'express';
import { aiAnalysisController } from '../controllers/ai-analysis.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { triggerAuditSchema, triggerScoreSchema } from '../validators/ai.validator.js';

export const aiRouter = Router();

aiRouter.post(
  '/audit',
  validateBody(triggerAuditSchema),
  asyncHandler(aiAnalysisController.runWebsiteAudit)
);
aiRouter.post(
  '/score',
  validateBody(triggerScoreSchema),
  asyncHandler(aiAnalysisController.scoreLead)
);
aiRouter.get('/requirements', asyncHandler(aiAnalysisController.listRequirements));
