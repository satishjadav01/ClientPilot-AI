import { Router } from 'express';
import { searchController } from '../controllers/search.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { executeSearchSchema } from '../validators/search.validator.js';

export const searchRouter = Router();

searchRouter.get('/providers', asyncHandler(searchController.getProviders));
searchRouter.post('/execute', validateBody(executeSearchSchema), asyncHandler(searchController.execute));
searchRouter.get('/results', asyncHandler(searchController.listResults));
searchRouter.get('/history', asyncHandler(searchController.listHistory));
