import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const activityRepository = {
  async findMany(params: {
    where: Prisma.ActivityLogWhereInput;
    skip: number;
    take: number;
  }) {
    const [total, items] = await Promise.all([
      prisma.activityLog.count({ where: params.where }),
      prisma.activityLog.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          user: { select: { id: true, displayName: true, email: true } },
        },
      }),
    ]);
    return { total, items };
  },

  create(data: Prisma.ActivityLogCreateInput) {
    return prisma.activityLog.create({ data });
  },
};
