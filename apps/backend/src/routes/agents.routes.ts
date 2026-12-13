import { Router } from 'express';
import { agentController } from '../controllers/agent.controller.js';
import { requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  dispatchAgentSchema,
  updateAgentConfigSchema,
} from '../validators/agent.validator.js';

export const agentsRouter = Router();

agentsRouter.get(
  '/configs',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(agentController.listConfigs)
);
agentsRouter.patch(
  '/configs/:agentType',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(updateAgentConfigSchema),
  asyncHandler(agentController.updateConfig)
);
agentsRouter.post(
  '/execute',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  validateBody(dispatchAgentSchema),
  asyncHandler(agentController.dispatch)
);
agentsRouter.get(
  '/executions',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(agentController.listExecutions)
);
agentsRouter.get(
  '/stats',
  requireRole('USER', 'ADMIN', 'SUPER_ADMIN'),
  asyncHandler(agentController.getStats)
);
