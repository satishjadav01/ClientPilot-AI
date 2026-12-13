import type { Request, Response } from 'express';
import { aiAnalysisService } from '../services/ai-analysis.service.js';
import { websiteAuditReportService } from '../services/website-audit-report.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listAuditsQuerySchema } from '../validators/ai.validator.js';

export const aiAnalysisController = {
  async listAudits(req: Request, res: Response) {
    const parsed = listAuditsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await aiAnalysisService.listAudits(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async getAuditById(req: Request, res: Response) {
    const audit = await aiAnalysisService.getAuditById(String(req.params.id));
    sendSuccess(res, audit);
  },

  async getAuditStats(_req: Request, res: Response) {
    const stats = await aiAnalysisService.getAuditStats();
    sendSuccess(res, stats);
  },

  async getStructuredReport(req: Request, res: Response) {
    const report = await websiteAuditReportService.buildStructuredReport(String(req.params.id));
    sendSuccess(res, report);
  },

  async compareAudits(req: Request, res: Response) {
    const baseId = typeof req.query.baseId === 'string' ? req.query.baseId : '';
    const targetId = typeof req.query.targetId === 'string' ? req.query.targetId : '';
    if (!baseId || !targetId) {
      throw AppError.badRequest('Both baseId and targetId query parameters are required.');
    }
    const comparison = await websiteAuditReportService.compareAudits(baseId, targetId);
    sendSuccess(res, comparison);
  },

  async exportAuditPdf(req: Request, res: Response) {
    const { filename, buffer } = await websiteAuditReportService.exportAuditPdf(
      String(req.params.id)
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(buffer);
  },

  async runWebsiteAudit(req: Request, res: Response) {
    const audit = await aiAnalysisService.runWebsiteAudit(req.body, req.user?.id);
    sendSuccess(res, audit, 201);
  },

  async detectCompanyTech(req: Request, res: Response) {
    const result = await aiAnalysisService.detectCompanyTechnologies(
      String(req.params.id),
      typeof req.body?.url === 'string' ? req.body.url : undefined,
      req.user?.id
    );
    sendSuccess(res, result);
  },

  async detectCompanyRequirements(req: Request, res: Response) {
    const result = await aiAnalysisService.detectDevelopmentRequirements(
      String(req.params.id),
      req.user?.id
    );
    sendSuccess(res, result);
  },

  async listRequirements(req: Request, res: Response) {
    const items = await aiAnalysisService.listRequirements({
      companyId: typeof req.query.companyId === 'string' ? req.query.companyId : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    sendSuccess(res, { items });
  },

  async scoreLead(req: Request, res: Response) {
    const score = await aiAnalysisService.scoreLead(req.body, req.user?.id);
    sendSuccess(res, score, 201);
  },
};
