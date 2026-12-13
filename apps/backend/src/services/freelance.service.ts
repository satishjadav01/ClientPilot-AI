import {
  DEFAULT_TECHNICAL_SKILLS,
  FREELANCE_CATEGORIES,
  type FreelanceCategory,
} from '@clientpilot/shared';
import type { Prisma } from '@prisma/client';
import {
  fetchFromArbeitnow,
  fetchFromRemotive,
  type RawFreelanceOpportunity,
} from '../freelance/public-job-providers.js';
import {
  classifyFreelanceCategory,
  computeOpportunityDedupeKey,
  extractSkillsFromText,
  matchSkills,
} from '../freelance/skill-matcher.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { freelanceRepository } from '../repositories/freelance.repository.js';
import { searchProviderRegistry } from '../search/provider-registry.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

const ALLOWED_SORT = ['matchScore', 'publishedAt', 'createdAt'] as const;

export const freelanceService = {
  getCategories() {
    return {
      categories: FREELANCE_CATEGORIES,
      platforms: [
        { code: 'remotive', name: 'Remotive Remote Jobs (Public API)' },
        { code: 'arbeitnow', name: 'Arbeitnow Job Board (Public API)' },
        { code: 'google_cse', name: 'Google Custom Search API' },
        { code: 'bing_search', name: 'Bing Web Search API' },
        { code: 'brave_search', name: 'Brave Search API' },
      ],
    };
  },

  async getSkillsProfile(userId: string) {
    const profile = await freelanceRepository.getProfile(userId);
    return {
      skills: profile?.skills ?? DEFAULT_TECHNICAL_SKILLS,
      preferredCategories: profile?.preferredCategories ?? [],
    };
  },

  async updateSkillsProfile(
    userId: string,
    data: { skills: string[]; preferredCategories: FreelanceCategory[] }
  ) {
    return freelanceRepository.upsertProfile(userId, {
      skills: data.skills,
      preferredCategories: data.preferredCategories,
    });
  },

  async discover(
    userId: string,
    params: {
      category: FreelanceCategory;
      platform?: 'remotive' | 'arbeitnow' | 'google_cse' | 'bing_search' | 'brave_search';
      keywords?: string;
      limit?: number;
    },
    customFetcher?: () => Promise<RawFreelanceOpportunity[]>
  ) {
    const platform = params.platform ?? 'remotive';
    const categoryMeta = FREELANCE_CATEGORIES.find((c) => c.id === params.category);
    const searchKeyword =
      params.keywords?.trim() || categoryMeta?.keywords[0] || 'react';

    const profile = await this.getSkillsProfile(userId);
    let rawOpps: RawFreelanceOpportunity[] = [];

    if (customFetcher) {
      rawOpps = await customFetcher();
    } else if (platform === 'remotive') {
      rawOpps = await fetchFromRemotive({
        search: searchKeyword,
        limit: params.limit ?? 15,
      });
    } else if (platform === 'arbeitnow') {
      rawOpps = await fetchFromArbeitnow({ limit: params.limit ?? 15 });
    } else {
      const adapter = searchProviderRegistry.getAdapter(platform);
      const searchResults = await adapter.search({
        query: `${searchKeyword} freelance OR project OR developer`,
        limit: params.limit ?? 10,
      });
      rawOpps = searchResults.map((r) => ({
        title: r.title,
        description: r.snippet ?? r.title,
        projectUrl: r.sourceUrl,
        requiredSkills: extractSkillsFromText(`${r.title} ${r.snippet ?? ''}`),
        sourcePlatform: platform,
      }));
    }

    const uniqueByKey = new Map<string, RawFreelanceOpportunity>();
    for (const opp of rawOpps) {
      const key = computeOpportunityDedupeKey(opp.projectUrl);
      if (!uniqueByKey.has(key)) {
        uniqueByKey.set(key, opp);
      }
    }

    const rows: Prisma.FreelanceOpportunityCreateManyInput[] = Array.from(
      uniqueByKey.entries()
    ).map(([dedupeKey, opp]) => {
      const classified = classifyFreelanceCategory(
        `${opp.title} ${opp.description}`,
        params.category
      );
      const { matchedSkills, matchScore } = matchSkills(
        opp.requiredSkills,
        profile.skills
      );

      return {
        userId,
        category: classified,
        title: opp.title,
        description: opp.description,
        clientName: opp.clientName ?? null,
        projectUrl: opp.projectUrl,
        requiredSkills: opp.requiredSkills,
        matchedSkills,
        matchScore,
        budget: opp.budget ?? null,
        location: opp.location ?? null,
        publishedAt: opp.publishedAt ?? null,
        deadlineAt: opp.deadlineAt ?? null,
        sourcePlatform: opp.sourcePlatform,
        dedupeKey,
      };
    });

    const { insertedCount } = await freelanceRepository.insertDeduplicated(rows);

    await activityRepository.create({
      entityType: 'FreelanceOpportunity',
      entityId: platform,
      action: 'FREELANCE_DISCOVERY_RUN',
      user: { connect: { id: userId } },
      metadata: {
        platform,
        category: params.category,
        fetched: rawOpps.length,
        inserted: insertedCount,
      },
    });

    return {
      platform,
      category: params.category,
      fetchedCount: rawOpps.length,
      insertedCount,
      duplicatesSkipped: rawOpps.length - insertedCount,
    };
  },

  async listOpportunities(query: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    category?: FreelanceCategory;
    sourcePlatform?: string;
    minMatchScore?: number;
  }) {
    const { page, limit, skip, sortBy, sortOrder, search } = normalizePagination(
      query,
      ALLOWED_SORT,
      'matchScore'
    );

    const where: Prisma.FreelanceOpportunityWhereInput = {
      ...(query.category ? { category: query.category } : {}),
      ...(query.sourcePlatform ? { sourcePlatform: query.sourcePlatform } : {}),
      ...(typeof query.minMatchScore === 'number'
        ? { matchScore: { gte: query.minMatchScore } }
        : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { clientName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const { total, items } = await freelanceRepository.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
    });

    return {
      items: items.map((o) => ({
        id: o.id,
        category: o.category,
        title: o.title,
        description: o.description,
        clientName: o.clientName,
        projectUrl: o.projectUrl,
        requiredSkills: o.requiredSkills,
        matchedSkills: o.matchedSkills,
        matchScore: o.matchScore,
        budget: o.budget,
        location: o.location,
        publishedAt: o.publishedAt?.toISOString() ?? null,
        deadlineAt: o.deadlineAt?.toISOString() ?? null,
        sourcePlatform: o.sourcePlatform,
        createdAt: o.createdAt.toISOString(),
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  },
};
