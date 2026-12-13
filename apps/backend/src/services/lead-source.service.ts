import type { LeadSourceType, Prisma } from '@prisma/client';
import { leadSourceRepository } from '../repositories/lead-source.repository.js';
import { AppError } from '../utils/app-error.js';

export const leadSourceService = {
  list() {
    return leadSourceRepository.findAll();
  },

  create(data: {
    name: string;
    code: string;
    sourceType: LeadSourceType;
    baseUrl?: string;
    isActive?: boolean;
  }) {
    return leadSourceRepository.create(data);
  },

  async update(id: string, data: Prisma.LeadSourceUpdateInput) {
    const existing = await leadSourceRepository.findById(id);
    if (!existing) throw AppError.notFound('Lead source not found.');
    return leadSourceRepository.update(id, data);
  },
};
