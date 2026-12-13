import { Router } from 'express';
import { syncController } from '../controllers/sync.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { runSyncSchema, updateQuotaSchema } from '../validators/sync.validator.js';

export const syncRouter = Router();

syncRouter.post(
  '/run',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(runSyncSchema),
  asyncHandler(syncController.runSync)
);
syncRouter.get(
  '/stats',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(syncController.getStats)
);
syncRouter.get(
  '/runs',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(syncController.listRuns)
);
syncRouter.get(
  '/failed',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(syncController.listFailed)
);
syncRouter.post(
  '/failed/:id/retry',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(syncController.retryFailed)
);
syncRouter.get(
  '/quotas',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(syncController.getQuotas)
);
syncRouter.put(
  '/quotas/:providerCode',
  requireRole('ADMIN', 'SUPER_ADMIN'),
  validateBody(updateQuotaSchema),
  asyncHandler(syncController.updateQuota)
);
