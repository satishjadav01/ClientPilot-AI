import crypto from 'node:crypto';
import type { Prisma, SearchCategory } from '@prisma/client';
import { SEARCH_CATEGORIES } from '@clientpilot/shared';
import { activityRepository } from '../repositories/activity.repository.js';
import { searchRepository } from '../repositories/search.repository.js';
import { searchProviderRegistry } from '../search/provider-registry.js';
import { checkProviderRateLimit, withRetry } from '../search/rate-limiter.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

export function buildSearchQueryText(params: {
  category: SearchCategory;
  keywords?: string;
  country?: string;
  city?: string;
}): string {
  const categoryMeta = SEARCH_CATEGORIES.find((c) => c.id === params.category);
  const parts: string[] = [];
  if (params.keywords?.trim()) {
    parts.push(params.keywords.trim());
  } else if (categoryMeta) {
    parts.push(categoryMeta.defaultQuery);
  }
  if (params.city?.trim()) parts.push(params.city.trim());
  if (params.country?.trim()) parts.push(params.country.trim());
  return parts.join(' ').trim();
}

export function computeSearchDedupeKey(sourceUrl: string): string {
  const normalized = sourceUrl.trim().replace(/\/+$/, '').toLowerCase();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export const searchService = {
  getProvidersAndCategories() {
    return {
      providers: searchProviderRegistry.listProviders(),
      categories: SEARCH_CATEGORIES,
    };
  },

  async executeSearch(
    userId: string,
    params: {
      category: SearchCategory;
      keywords?: string;
      country?: string;
      city?: string;
      provider?: string;
      limit?: number;
    },
    registry = searchProviderRegistry
  ) {
    const adapter = registry.getAdapter(params.provider);
    checkProviderRateLimit(adapter.code);

    const queryText = buildSearchQueryText(params);
    const limit = params.limit ?? 10;

    const searchQuery = await searchRepository.createQuery({
      userId,
      queryText,
      category: params.category,
      providerCode: adapter.code,
      country: params.country?.trim() || undefined,
      city: params.city?.trim() || undefined,
      filters: {
        keywords: params.keywords ?? null,
        limit,
      },
    });

    const rawResults = await withRetry(() =>
      adapter.search({
        query: queryText,
        country: params.country,
        city: params.city,
        limit,
      })
    );

    const uniqueByKey = new Map<string, (typeof rawResults)[number]>();
    for (const item of rawResults) {
      const key = computeSearchDedupeKey(item.sourceUrl);
      if (!uniqueByKey.has(key)) {
        uniqueByKey.set(key, item);
      }
    }

    const rowsToInsert = Array.from(uniqueByKey.entries()).map(([dedupeKey, item]) => ({
      searchQueryId: searchQuery.id,
      providerCode: adapter.code,
      category: params.category,
      title: item.title,
      snippet: item.snippet,
      sourceUrl: item.sourceUrl,
      domain: item.domain,
      country: params.country?.trim() || undefined,
      city: params.city?.trim() || undefined,
      dedupeKey,
      rawMetadata: item.rawMetadata as Prisma.InputJsonValue,
    }));

    const { insertedCount } = await searchRepository.insertDeduplicatedResults(rowsToInsert);
    await searchRepository.updateQueryCount(searchQuery.id, insertedCount);

    await activityRepository.create({
      entityType: 'SearchQuery',
      entityId: searchQuery.id,
      action: 'EXECUTED',
      user: { connect: { id: userId } },
      metadata: {
        provider: adapter.code,
        category: params.category,
        fetched: rawResults.length,
        inserted: insertedCount,
      },
    });

    return {
      queryId: searchQuery.id,
      queryText,
      providerCode: adapter.code,
      category: params.category,
      fetchedCount: rawResults.length,
      insertedCount,
      duplicatesSkipped: rawResults.length - insertedCount,
    };
  },

  async listResults(query: {
    page?: number;
    limit?: number;
    search?: string;
    category?: SearchCategory;
    providerCode?: string;
    country?: string;
  }) {
    const { page, limit, skip, search } = normalizePagination(query, ['createdAt']);
    const where: Prisma.SearchResultWhereInput = {
      ...(query.category ? { category: query.category } : {}),
      ...(query.providerCode ? { providerCode: query.providerCode } : {}),
      ...(query.country ? { country: { equals: query.country, mode: 'insensitive' } } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { snippet: { contains: search, mode: 'insensitive' } },
              { domain: { contains: search, mode: 'insensitive' } },
              { sourceUrl: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const { total, items } = await searchRepository.findResults({ where, skip, take: limit });
    return {
      items: items.map((r) => ({
        id: r.id,
        providerCode: r.providerCode,
        category: r.category,
        title: r.title,
        snippet: r.snippet,
        sourceUrl: r.sourceUrl,
        domain: r.domain,
        country: r.country,
        city: r.city,
        createdAt: r.createdAt.toISOString(),
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  },

  async listHistory(userId: string, query: { page?: number; limit?: number }) {
    const { page, limit, skip } = normalizePagination(query, ['executedAt']);
    const { total, items } = await searchRepository.findHistory({ userId, skip, take: limit });
    return {
      items: items.map((h) => ({
        id: h.id,
        queryText: h.queryText,
        category: h.category,
        providerCode: h.providerCode,
        country: h.country,
        city: h.city,
        resultCount: h.resultCount,
        executedAt: h.executedAt.toISOString(),
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  },
};
