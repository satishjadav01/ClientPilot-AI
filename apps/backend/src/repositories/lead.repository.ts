import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const leadRepository = {
  async findMany(params: {
    where: Prisma.ClientLeadWhereInput;
    skip: number;
    take: number;
    orderBy: Prisma.ClientLeadOrderByWithRelationInput[];
  }) {
    const [total, items] = await Promise.all([
      prisma.clientLead.count({ where: params.where }),
      prisma.clientLead.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: params.orderBy,
        include: {
          company: { select: { id: true, name: true, domain: true, websiteUrl: true } },
          contacts: {
            where: { deletedAt: null },
            take: 1,
            select: { businessEmail: true, verificationStatus: true },
          },
          leadScores: {
            orderBy: { scoredAt: 'desc' },
            take: 1,
            select: { overallScore: true, icpFitScore: true },
          },
        },
      }),
    ]);
    return { total, items };
  },

  findById(id: string) {
    return prisma.clientLead.findFirst({
      where: { id, deletedAt: null },
      include: {
        company: true,
        source: true,
        contacts: { where: { deletedAt: null } },
        leadScores: { orderBy: { scoredAt: 'desc' } },
        recommendations: { orderBy: { generatedAt: 'desc' } },
      },
    });
  },

  create(data: Prisma.ClientLeadCreateInput) {
    return prisma.clientLead.create({ data });
  },

  update(id: string, data: Prisma.ClientLeadUpdateInput) {
    return prisma.clientLead.update({ where: { id }, data });
  },

  softDelete(id: string) {
    return prisma.clientLead.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  },
};
