import { Router } from 'express';
import { emailDiscoveryController } from '../controllers/email-discovery.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { discoverEmailsSchema } from '../validators/email-discovery.validator.js';

export const emailDiscoveryRouter = Router();

emailDiscoveryRouter.get('/providers', asyncHandler(emailDiscoveryController.providers));
emailDiscoveryRouter.post(
  '/discover',
  validateBody(discoverEmailsSchema),
  asyncHandler(emailDiscoveryController.discover)
);
