import { Router } from 'express';
import { freelanceController } from '../controllers/freelance.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { discoverFreelanceSchema, updateSkillsSchema } from '../validators/freelance.validator.js';

export const freelanceRouter = Router();

freelanceRouter.get('/categories', asyncHandler(freelanceController.categories));
freelanceRouter.get('/skills', asyncHandler(freelanceController.getSkills));
freelanceRouter.put('/skills', validateBody(updateSkillsSchema), asyncHandler(freelanceController.updateSkills));
freelanceRouter.post('/discover', validateBody(discoverFreelanceSchema), asyncHandler(freelanceController.discover));
freelanceRouter.get('/opportunities', asyncHandler(freelanceController.list));
