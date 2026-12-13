import { Router } from 'express';
import { contactVerificationController } from '../controllers/contact-verification.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  bulkVerifyContactsSchema,
  verifyContactSchema,
} from '../validators/contact-verification.validator.js';

export const contactVerificationRouter = Router();

contactVerificationRouter.get(
  '/providers',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  contactVerificationController.getProviders
);
contactVerificationRouter.get(
  '/stats',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactVerificationController.getStats)
);
contactVerificationRouter.get(
  '/history',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactVerificationController.getHistory)
);
contactVerificationRouter.post(
  '/contacts/:id/verify',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(verifyContactSchema),
  asyncHandler(contactVerificationController.verifyOne)
);
contactVerificationRouter.post(
  '/bulk',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(bulkVerifyContactsSchema),
  asyncHandler(contactVerificationController.verifyBulk)
);
