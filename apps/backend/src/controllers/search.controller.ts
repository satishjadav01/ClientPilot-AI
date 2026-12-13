import type { Request, Response } from 'express';
import { searchService } from '../services/search.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';
import { listSearchResultsSchema } from '../validators/search.validator.js';

export const searchController = {
  async getProviders(_req: Request, res: Response) {
    sendSuccess(res, searchService.getProvidersAndCategories());
  },

  async execute(req: Request, res: Response) {
    const result = await searchService.executeSearch(req.user!.id, req.body);
    sendSuccess(res, result, 201);
  },

  async listResults(req: Request, res: Response) {
    const parsed = listSearchResultsSchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
    }
    const result = await searchService.listResults(parsed.data);
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },

  async listHistory(req: Request, res: Response) {
    const result = await searchService.listHistory(req.user!.id, {
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    sendSuccess(res, { items: result.items, ...result.meta }, 200, result.meta);
  },
};
