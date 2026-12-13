import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

const COMPANY_CONTACT_SELECT = {
  id: true,
  name: true,
  domain: true,
  websiteUrl: true,
  country: true,
  countryCode: true,
} as const;

export const contactRepository = {
  async findMany(params: {
    where: Prisma.ContactWhereInput;
    skip: number;
    take: number;
    orderBy: Prisma.ContactOrderByWithRelationInput[];
  }) {
    const [total, items] = await Promise.all([
      prisma.contact.count({ where: params.where }),
      prisma.contact.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: params.orderBy,
        include: {
          company: { select: COMPANY_CONTACT_SELECT },
        },
      }),
    ]);
    return { total, items };
  },

  findAllForExport(params: {
    where: Prisma.ContactWhereInput;
    orderBy: Prisma.ContactOrderByWithRelationInput[];
    take?: number;
  }) {
    return prisma.contact.findMany({
      where: params.where,
      orderBy: params.orderBy,
      take: params.take ?? 5000,
      include: {
        company: { select: COMPANY_CONTACT_SELECT },
      },
    });
  },

  findById(id: string) {
    return prisma.contact.findFirst({
      where: { id, deletedAt: null },
      include: {
        company: { select: COMPANY_CONTACT_SELECT },
        verifications: { orderBy: { checkedAt: 'desc' }, take: 15 },
      },
    });
  },

  create(data: Prisma.ContactCreateInput) {
    return prisma.contact.create({ data });
  },

  update(id: string, data: Prisma.ContactUpdateInput) {
    return prisma.contact.update({ where: { id }, data });
  },

  softDelete(id: string) {
    return prisma.contact.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  },
};
