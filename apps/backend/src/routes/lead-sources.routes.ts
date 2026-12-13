import { Router } from 'express';
import { leadSourceController } from '../controllers/lead-source.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { createLeadSourceSchema, updateLeadSourceSchema } from '../validators/lead-source.validator.js';

export const leadSourcesRouter = Router();

leadSourcesRouter.get('/', asyncHandler(leadSourceController.list));
leadSourcesRouter.post(
  '/',
  requireRole('SUPER_ADMIN', 'ADMIN'),
  validateBody(createLeadSourceSchema),
  asyncHandler(leadSourceController.create)
);
leadSourcesRouter.patch(
  '/:id',
  requireRole('SUPER_ADMIN', 'ADMIN'),
  validateBody(updateLeadSourceSchema),
  asyncHandler(leadSourceController.update)
);
