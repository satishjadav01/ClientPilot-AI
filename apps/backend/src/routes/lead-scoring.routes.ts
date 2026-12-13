import { Router } from 'express';
import { leadScoringController } from '../controllers/lead-scoring.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  recalculateLeadsSchema,
  updateLeadScoreWeightsSchema,
} from '../validators/lead-scoring.validator.js';

export const leadScoringRouter = Router();

leadScoringRouter.get(
  '/',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(leadScoringController.listScores)
);
leadScoringRouter.get(
  '/weights',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(leadScoringController.getWeights)
);
leadScoringRouter.put(
  '/weights',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(updateLeadScoreWeightsSchema),
  asyncHandler(leadScoringController.updateWeights)
);
leadScoringRouter.post(
  '/recalculate',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(recalculateLeadsSchema),
  asyncHandler(leadScoringController.recalculate)
);
leadScoringRouter.post(
  '/leads/:id/score',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(leadScoringController.scoreOne)
);
leadScoringRouter.get(
  '/leads/:id/history',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(leadScoringController.getHistory)
);
