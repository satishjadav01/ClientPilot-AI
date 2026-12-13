import type { FreelanceCategory, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const freelanceRepository = {
  getProfile(userId: string) {
    return prisma.freelanceProfile.findUnique({ where: { userId } });
  },

  upsertProfile(
    userId: string,
    data: { skills: string[]; preferredCategories: FreelanceCategory[] }
  ) {
    return prisma.freelanceProfile.upsert({
      where: { userId },
      update: data,
      create: { userId, ...data },
    });
  },

  async insertDeduplicated(rows: Prisma.FreelanceOpportunityCreateManyInput[]) {
    if (rows.length === 0) return { insertedCount: 0 };
    const result = await prisma.freelanceOpportunity.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return { insertedCount: result.count };
  },

  async findMany(params: {
    where: Prisma.FreelanceOpportunityWhereInput;
    skip: number;
    take: number;
    orderBy: Prisma.FreelanceOpportunityOrderByWithRelationInput[];
  }) {
    const [total, items] = await Promise.all([
      prisma.freelanceOpportunity.count({ where: params.where }),
      prisma.freelanceOpportunity.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: params.orderBy,
      }),
    ]);
    return { total, items };
  },
};
