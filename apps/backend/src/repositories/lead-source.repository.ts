import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const leadSourceRepository = {
  findAll() {
    return prisma.leadSource.findMany({
      orderBy: { createdAt: 'desc' },
    });
  },

  findById(id: string) {
    return prisma.leadSource.findUnique({ where: { id } });
  },

  create(data: Prisma.LeadSourceCreateInput) {
    return prisma.leadSource.create({ data });
  },

  update(id: string, data: Prisma.LeadSourceUpdateInput) {
    return prisma.leadSource.update({ where: { id }, data });
  },
};
