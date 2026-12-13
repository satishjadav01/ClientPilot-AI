import type { Prisma, SearchCategory } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const searchRepository = {
  createQuery(data: {
    userId: string;
    queryText: string;
    category: SearchCategory;
    providerCode: string;
    country?: string;
    city?: string;
    filters?: Prisma.InputJsonValue;
  }) {
    return prisma.searchQuery.create({ data });
  },

  updateQueryCount(id: string, resultCount: number) {
    return prisma.searchQuery.update({
      where: { id },
      data: { resultCount },
    });
  },

  async insertDeduplicatedResults(
    rows: Array<{
      searchQueryId: string;
      providerCode: string;
      category: SearchCategory;
      title: string;
      snippet: string | null;
      sourceUrl: string;
      domain: string | null;
      country?: string;
      city?: string;
      dedupeKey: string;
      rawMetadata: Prisma.InputJsonValue;
    }>
  ) {
    if (rows.length === 0) return { insertedCount: 0 };
    const result = await prisma.searchResult.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return { insertedCount: result.count };
  },

  async findResults(params: {
    where: Prisma.SearchResultWhereInput;
    skip: number;
    take: number;
  }) {
    const [total, items] = await Promise.all([
      prisma.searchResult.count({ where: params.where }),
      prisma.searchResult.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);
    return { total, items };
  },

  async findHistory(params: { userId: string; skip: number; take: number }) {
    const where: Prisma.SearchQueryWhereInput = { userId: params.userId };
    const [total, items] = await Promise.all([
      prisma.searchQuery.count({ where }),
      prisma.searchQuery.findMany({
        where,
        skip: params.skip,
        take: params.take,
        orderBy: [{ executedAt: 'desc' }, { id: 'desc' }],
      }),
    ]);
    return { total, items };
  },
};
