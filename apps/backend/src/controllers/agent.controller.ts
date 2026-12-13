import type { Request, Response } from 'express';
import type { SpecializedAgentType } from '@clientpilot/shared';
import { agentOrchestratorService } from '../services/agent-orchestrator.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listAgentExecutionsQuerySchema } from '../validators/agent.validator.js';

export const agentController = {
  async listConfigs(_req: Request, res: Response) {
    const configs = await agentOrchestratorService.listConfigs();
    sendSuccess(res, { items: configs });
  },

  async updateConfig(req: Request, res: Response) {
    const updated = await agentOrchestratorService.updateConfig(
      String(req.params.agentType) as SpecializedAgentType,
      req.body,
      req.user?.id
    );
    sendSuccess(res, updated);
  },

  async dispatch(req: Request, res: Response) {
    const execution = await agentOrchestratorService.dispatchAgent(req.body, req.user?.id);
    sendSuccess(res, execution, 201);
  },

  async listExecutions(req: Request, res: Response) {
    const parsed = listAgentExecutionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const items = await agentOrchestratorService.listExecutions(parsed.data);
    sendSuccess(res, { items });
  },

  async getStats(_req: Request, res: Response) {
    const stats = await agentOrchestratorService.getStats();
    sendSuccess(res, stats);
  },

  async researchCompany(req: Request, res: Response) {
    const result = await agentOrchestratorService.researchCompany(
      String(req.params.id),
      req.user?.id
    );
    sendSuccess(res, result, 201);
  },
};
