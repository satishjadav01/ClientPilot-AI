import { Router } from 'express';
import { phoneDiscoveryController } from '../controllers/phone-discovery.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { discoverPhonesSchema } from '../validators/phone-discovery.validator.js';

export const phoneDiscoveryRouter = Router();

phoneDiscoveryRouter.get('/providers', asyncHandler(phoneDiscoveryController.providers));
phoneDiscoveryRouter.post(
  '/discover',
  validateBody(discoverPhonesSchema),
  asyncHandler(phoneDiscoveryController.discover)
);
phoneDiscoveryRouter.get('/history', asyncHandler(phoneDiscoveryController.history));
