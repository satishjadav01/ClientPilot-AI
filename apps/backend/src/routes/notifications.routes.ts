import { Router } from 'express';
import { notificationController } from '../controllers/notification.controller.js';
import { asyncHandler } from '../utils/async-handler.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', asyncHandler(notificationController.list));
notificationsRouter.patch('/:id/read', asyncHandler(notificationController.markRead));
notificationsRouter.post('/read-all', asyncHandler(notificationController.markAllRead));
