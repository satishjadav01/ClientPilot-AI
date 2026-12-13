import type { BusinessCategory, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const keywordRepository = {
  findAll(userId: string) {
    return prisma.searchKeyword.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  },

  create(data: {
    userId: string;
    keyword: string;
    businessCategory?: BusinessCategory;
    country?: string;
    city?: string;
    industry?: string;
  }) {
    return prisma.searchKeyword.create({ data });
  },

  update(id: string, userId: string, data: Prisma.SearchKeywordUpdateInput) {
    return prisma.searchKeyword.updateMany({
      where: { id, userId, deletedAt: null },
      data,
    });
  },

  softDelete(id: string, userId: string) {
    return prisma.searchKeyword.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  },
};
