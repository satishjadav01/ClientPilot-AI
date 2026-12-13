import { Router } from 'express';
import { agentController } from '../controllers/agent.controller.js';
import { aiAnalysisController } from '../controllers/ai-analysis.controller.js';
import { companyController } from '../controllers/company.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/async-handler.js';
import { createCompanySchema, updateCompanySchema } from '../validators/company.validator.js';

export const companiesRouter = Router();

companiesRouter.get('/', asyncHandler(companyController.list));
companiesRouter.get('/export/csv', asyncHandler(companyController.exportCsv));
companiesRouter.get('/:id', asyncHandler(companyController.getById));
companiesRouter.post('/:id/detect-tech', asyncHandler(aiAnalysisController.detectCompanyTech));
companiesRouter.post(
  '/:id/detect-requirements',
  asyncHandler(aiAnalysisController.detectCompanyRequirements)
);
companiesRouter.post('/:id/research', asyncHandler(agentController.researchCompany));
companiesRouter.post('/', validateBody(createCompanySchema), asyncHandler(companyController.create));
companiesRouter.patch('/:id', validateBody(updateCompanySchema), asyncHandler(companyController.update));
companiesRouter.delete('/:id', asyncHandler(companyController.remove));
