import { Router } from 'express';
import { discoveryController } from '../controllers/discovery.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  createKeywordSchema,
  runCompanyDiscoverySchema,
  toggleKeywordSchema,
} from '../validators/discovery.validator.js';

export const discoveryRouter = Router();

discoveryRouter.get('/markets', asyncHandler(discoveryController.markets));
discoveryRouter.get('/stats/countries', asyncHandler(discoveryController.countryStats));
discoveryRouter.post(
  '/run',
  validateBody(runCompanyDiscoverySchema),
  asyncHandler(discoveryController.runDiscovery)
);
discoveryRouter.get('/history', asyncHandler(discoveryController.history));
discoveryRouter.get('/keywords', asyncHandler(discoveryController.listKeywords));
discoveryRouter.post(
  '/keywords',
  validateBody(createKeywordSchema),
  asyncHandler(discoveryController.createKeyword)
);
discoveryRouter.patch(
  '/keywords/:id',
  validateBody(toggleKeywordSchema),
  asyncHandler(discoveryController.toggleKeyword)
);
discoveryRouter.delete('/keywords/:id', asyncHandler(discoveryController.deleteKeyword));
