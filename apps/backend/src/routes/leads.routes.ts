import { Router } from 'express';
import { leadScoringController } from '../controllers/lead-scoring.controller.js';
import { leadController } from '../controllers/lead.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { createLeadSchema, createManualLeadSchema, updateLeadSchema } from '../validators/lead.validator.js';

export const leadsRouter = Router();

leadsRouter.get('/', asyncHandler(leadController.list));
leadsRouter.get('/export/csv', asyncHandler(leadController.exportCsv));
leadsRouter.post('/manual', validateBody(createManualLeadSchema), asyncHandler(leadController.createManual));
leadsRouter.get('/:id', asyncHandler(leadController.getById));
leadsRouter.post('/:id/score', asyncHandler(leadScoringController.scoreOne));
leadsRouter.get('/:id/score-history', asyncHandler(leadScoringController.getHistory));
leadsRouter.post('/:id/recommendations', asyncHandler(leadController.generateRecommendations));
leadsRouter.post('/', validateBody(createLeadSchema), asyncHandler(leadController.create));
leadsRouter.patch('/:id', validateBody(updateLeadSchema), asyncHandler(leadController.update));
leadsRouter.delete('/:id', asyncHandler(leadController.remove));
