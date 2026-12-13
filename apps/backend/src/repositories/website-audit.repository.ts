import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const websiteAuditRepository = {
  async findMany(params: {
    where: Prisma.WebsiteAuditWhereInput;
    skip: number;
    take: number;
  }) {
    const [total, items] = await Promise.all([
      prisma.websiteAudit.count({ where: params.where }),
      prisma.websiteAudit.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: [{ auditedAt: 'desc' }, { id: 'desc' }],
        include: {
          company: { select: { id: true, name: true, domain: true } },
        },
      }),
    ]);
    return { total, items };
  },

  findById(id: string) {
    return prisma.websiteAudit.findUnique({
      where: { id },
      include: {
        company: { select: { id: true, name: true, domain: true } },
      },
    });
  },

  create(data: Prisma.WebsiteAuditCreateInput) {
    return prisma.websiteAudit.create({ data });
  },
};
