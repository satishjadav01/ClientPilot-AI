import { Router } from 'express';
import { contactVerificationController } from '../controllers/contact-verification.controller.js';
import { contactController } from '../controllers/contact.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  bulkVerifyContactsSchema,
  verifyContactSchema,
} from '../validators/contact-verification.validator.js';
import { createContactSchema, updateContactSchema } from '../validators/contact.validator.js';

export const contactsRouter = Router();

contactsRouter.get(
  '/',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactController.list)
);
contactsRouter.get(
  '/dashboard-metrics',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactController.getDashboardMetrics)
);
contactsRouter.get(
  '/verification-stats',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactVerificationController.getStats)
);
contactsRouter.get(
  '/export/csv',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactController.exportCsv)
);
contactsRouter.post(
  '/verify-bulk',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(bulkVerifyContactsSchema),
  asyncHandler(contactVerificationController.verifyBulk)
);
contactsRouter.get(
  '/:id',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactController.getById)
);
contactsRouter.post(
  '/:id/verify',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(verifyContactSchema),
  asyncHandler(contactVerificationController.verifyOne)
);
contactsRouter.post(
  '/',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(createContactSchema),
  asyncHandler(contactController.create)
);
contactsRouter.patch(
  '/:id',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(updateContactSchema),
  asyncHandler(contactController.update)
);
contactsRouter.delete(
  '/:id',
  requireRole('ADMIN', 'SUPER_ADMIN'),
  asyncHandler(contactController.remove)
);
