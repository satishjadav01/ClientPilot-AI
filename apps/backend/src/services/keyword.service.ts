import type { BusinessCategory } from '@prisma/client';
import { keywordRepository } from '../repositories/keyword.repository.js';
import { AppError } from '../utils/app-error.js';

export const keywordService = {
  list(userId: string) {
    return keywordRepository.findAll(userId);
  },

  create(
    userId: string,
    data: {
      keyword: string;
      businessCategory?: BusinessCategory;
      country?: string;
      city?: string;
      industry?: string;
    }
  ) {
    return keywordRepository.create({
      userId,
      keyword: data.keyword.trim(),
      businessCategory: data.businessCategory,
      country: data.country?.trim() || undefined,
      city: data.city?.trim() || undefined,
      industry: data.industry?.trim() || undefined,
    });
  },

  async toggle(id: string, userId: string, isActive: boolean) {
    const res = await keywordRepository.update(id, userId, { isActive });
    if (res.count === 0) throw AppError.notFound('Search keyword not found.');
    return { id, isActive };
  },

  async remove(id: string, userId: string) {
    const res = await keywordRepository.softDelete(id, userId);
    if (res.count === 0) throw AppError.notFound('Search keyword not found.');
  },
};
