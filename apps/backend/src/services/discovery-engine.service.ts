import { findCountryByNameOrCode, type BusinessCategory, type CountryLeadStat } from '@clientpilot/shared';
import { JobStatus, LeadSourceType, LeadStatus } from '@prisma/client';
import { classifyBusinessCategory, determineClientLabel } from '../discovery/company-classifier.js';
import { discoverBusinessesViaGooglePlaces } from '../discovery/google-places.adapter.js';
import {
  discoverBusinessesViaOsm,
  type DiscoveredBusinessCandidate,
} from '../discovery/osm-provider.js';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { searchProviderRegistry } from '../search/provider-registry.js';
import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { extractDomain } from '../search/types.js';

export interface RunCompanyDiscoveryInput {
  keyword: string;
  businessCategory: BusinessCategory;
  country: string;
  state?: string;
  city?: string;
  industry: string;
  provider?: 'osm' | 'google_places' | 'google_cse' | 'bing_search' | 'brave_search';
  limit?: number;
}

export const discoveryEngineService = {
  async runDiscovery(
    userId: string,
    input: RunCompanyDiscoveryInput,
    customFetcher?: (params: RunCompanyDiscoveryInput) => Promise<DiscoveredBusinessCandidate[]>
  ) {
    const providerCode = input.provider ?? 'osm';
    const market = findCountryByNameOrCode(input.country);
    const canonicalCountry = market?.name ?? input.country.trim();
    const countryCode = market?.code ?? null;

    const source = await prisma.leadSource.upsert({
      where: { code: providerCode },
      update: {},
      create: {
        code: providerCode,
        name:
          providerCode === 'osm'
            ? 'OpenStreetMap Places'
            : providerCode === 'google_places'
              ? 'Google Places API'
              : providerCode,
        sourceType: LeadSourceType.DIRECTORY,
        isActive: true,
      },
    });

    const job = await prisma.discoveryJob.create({
      data: {
        userId,
        sourceId: source.id,
        status: JobStatus.RUNNING,
        providerCode,
        country: canonicalCountry,
        state: input.state?.trim() || null,
        city: input.city?.trim() || null,
        businessCategory: input.businessCategory,
        startedAt: new Date(),
      },
    });

    try {
      let candidates: DiscoveredBusinessCandidate[] = [];

      if (customFetcher) {
        candidates = await customFetcher(input);
      } else if (providerCode === 'osm') {
        checkProviderRateLimit('osm', 20, 60_000);
        candidates = await discoverBusinessesViaOsm({
          query: input.keyword,
          country: canonicalCountry,
          city: input.city,
          industry: input.industry,
          limit: input.limit ?? 10,
        });
      } else if (providerCode === 'google_places') {
        candidates = await discoverBusinessesViaGooglePlaces({
          query: input.keyword,
          country: canonicalCountry,
          state: input.state,
          city: input.city,
          industry: input.industry,
          limit: input.limit ?? 10,
        });
      } else {
        checkProviderRateLimit(providerCode, 20, 60_000);
        const adapter = searchProviderRegistry.getAdapter(providerCode);
        const searchResults = await adapter.search({
          query: `${input.keyword} ${input.industry} ${input.city ?? ''} ${input.state ?? ''} ${canonicalCountry}`.trim(),
          country: countryCode ?? canonicalCountry,
          city: input.city,
          limit: input.limit ?? 10,
        });

        candidates = searchResults
          .filter((r) => Boolean(r.domain))
          .map((r) => ({
            name: r.title.split('|')[0]?.split('-')[0]?.trim() || r.domain!,
            websiteUrl: r.sourceUrl,
            domain: r.domain ?? extractDomain(r.sourceUrl) ?? r.sourceUrl,
            country: canonicalCountry,
            countryCode: countryCode ?? undefined,
            state: input.state,
            city: input.city,
            industry: input.industry,
            description: r.snippet ?? undefined,
            sourceUrl: r.sourceUrl,
            providerCode,
          }));
      }

      const uniqueByDomain = new Map<string, DiscoveredBusinessCandidate>();
      for (const c of candidates) {
        const key = c.domain.toLowerCase().trim();
        if (!uniqueByDomain.has(key)) {
          uniqueByDomain.set(key, c);
        }
      }

      let createdCount = 0;
      let duplicateCount = candidates.length - uniqueByDomain.size;
      const createdCompanyIds: string[] = [];

      for (const candidate of uniqueByDomain.values()) {
        const existingCompany = await prisma.company.findUnique({
          where: { domain: candidate.domain },
        });

        let companyId: string;
        if (existingCompany) {
          companyId = existingCompany.id;
          duplicateCount += 1;
        } else {
          const classified = classifyBusinessCategory(
            `${candidate.name} ${candidate.industry} ${candidate.description ?? ''}`,
            input.businessCategory
          );
          const created = await prisma.company.create({
            data: {
              name: candidate.name,
              domain: candidate.domain,
              websiteUrl: candidate.websiteUrl,
              industry: candidate.industry,
              businessCategory: classified,
              country: candidate.country || canonicalCountry,
              countryCode: candidate.countryCode ?? countryCode,
              state: candidate.state ?? input.state?.trim() ?? null,
              city: candidate.city ?? input.city?.trim() ?? null,
              description: candidate.description,
              sourceUrl: candidate.sourceUrl,
              providerCode: candidate.providerCode ?? providerCode,
              externalPlaceId: candidate.externalPlaceId ?? null,
              discoveredAt: new Date(),
            },
          });
          companyId = created.id;
          createdCount += 1;
          createdCompanyIds.push(created.id);
        }

        const dedupeKey = `${companyId}:${source.id}`;
        await prisma.clientLead.upsert({
          where: { dedupeKey },
          update: {},
          create: {
            companyId,
            sourceId: source.id,
            discoveryJobId: job.id,
            ownerId: userId,
            status: LeadStatus.NEW,
            clientLabel: determineClientLabel(candidate.evidenceSummary),
            evidenceSummary: candidate.evidenceSummary,
            sourceType: source.sourceType,
            country: candidate.country || canonicalCountry,
            countryCode: candidate.countryCode ?? countryCode,
            state: candidate.state ?? input.state?.trim() ?? null,
            city: candidate.city ?? input.city?.trim() ?? null,
            industry: candidate.industry,
            dedupeKey,
          },
        });
      }

      await prisma.discoveryJob.update({
        where: { id: job.id },
        data: {
          status: JobStatus.COMPLETED,
          totalFound: candidates.length,
          totalCreated: createdCount,
          totalDuplicates: duplicateCount,
          completedAt: new Date(),
        },
      });

      await activityRepository.create({
        entityType: 'DiscoveryJob',
        entityId: job.id,
        action: 'COMPANY_DISCOVERY_COMPLETED',
        user: { connect: { id: userId } },
        metadata: {
          provider: providerCode,
          country: canonicalCountry,
          state: input.state ?? null,
          city: input.city ?? null,
          found: candidates.length,
          created: createdCount,
          duplicates: duplicateCount,
        },
      });

      return {
        jobId: job.id,
        status: JobStatus.COMPLETED,
        providerCode,
        country: canonicalCountry,
        countryCode,
        totalFound: candidates.length,
        totalCreated: createdCount,
        totalDuplicates: duplicateCount,
        createdCompanyIds,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Company discovery failed';
      await prisma.discoveryJob.update({
        where: { id: job.id },
        data: {
          status: JobStatus.FAILED,
          errorMessage: message,
          completedAt: new Date(),
        },
      });
      throw err;
    }
  },

  async getHistory(
    userId: string,
    filters?: { country?: string; state?: string; city?: string; businessCategory?: BusinessCategory }
  ) {
    return prisma.discoveryJob.findMany({
      where: {
        userId,
        ...(filters?.country ? { country: { equals: filters.country, mode: 'insensitive' } } : {}),
        ...(filters?.state ? { state: { equals: filters.state, mode: 'insensitive' } } : {}),
        ...(filters?.city ? { city: { equals: filters.city, mode: 'insensitive' } } : {}),
        ...(filters?.businessCategory ? { businessCategory: filters.businessCategory } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: {
        source: { select: { name: true, code: true } },
      },
    });
  },

  async getCountryStats(): Promise<CountryLeadStat[]> {
    const [leadGroups, qualifiedGroups, companyGroups] = await Promise.all([
      prisma.clientLead.groupBy({
        by: ['country', 'countryCode'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      prisma.clientLead.groupBy({
        by: ['country'],
        where: { deletedAt: null, status: LeadStatus.QUALIFIED },
        _count: { _all: true },
      }),
      prisma.company.groupBy({
        by: ['country'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
    ]);

    const qualifiedMap = new Map(qualifiedGroups.map((q) => [q.country, q._count._all]));
    const companyMap = new Map(companyGroups.map((c) => [c.country, c._count._all]));

    return leadGroups
      .map((g) => ({
        country: g.country,
        countryCode: g.countryCode,
        totalLeads: g._count._all,
        qualifiedLeads: qualifiedMap.get(g.country) ?? 0,
        companiesCount: companyMap.get(g.country) ?? 0,
      }))
      .sort((a, b) => b.totalLeads - a.totalLeads);
  },
};
