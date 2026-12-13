import type { Prisma } from '@prisma/client';
import { activityRepository } from '../repositories/activity.repository.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

export const activityService = {
  async list(query: {
    page?: number;
    limit?: number;
    entityType?: string;
    entityId?: string;
    action?: string;
  }) {
    const { page, limit, skip } = normalizePagination(query, ['createdAt']);
    const where: Prisma.ActivityLogWhereInput = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.action ? { action: query.action } : {}),
    };

    const { total, items } = await activityRepository.findMany({ where, skip, take: limit });
    return { items, meta: buildPaginationMeta(total, page, limit) };
  },
};
