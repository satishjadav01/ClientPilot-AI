import { Router } from 'express';
import { activityController } from '../controllers/activity.controller.js';
import { asyncHandler } from '../utils/async-handler.js';

export const activityRouter = Router();

activityRouter.get('/', asyncHandler(activityController.list));
