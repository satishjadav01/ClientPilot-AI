import { EmailType, VerificationStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { discoverPhonesViaGooglePlaces } from '../phone-discovery/google-places-phone.adapter.js';
import { discoverPhonesViaOsm } from '../phone-discovery/osm-phone.adapter.js';
import type { DiscoveredPhoneCandidate } from '../phone-discovery/phone-parser.js';
import { discoverPhonesFromWebsite } from '../phone-discovery/website-phone-extractor.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { AppError } from '../utils/app-error.js';

export type PhoneDiscoveryProvider = 'contact_page' | 'osm' | 'google_places';

export const phoneDiscoveryService = {
  getProviders() {
    return [
      {
        code: 'contact_page',
        name: 'Official Website Contact Analyzer',
        configured: true,
      },
      {
        code: 'osm',
        name: 'OpenStreetMap Directory (Public API)',
        configured: true,
      },
      {
        code: 'google_places',
        name: 'Google Places API (Authorized)',
        configured: Boolean(env.GOOGLE_PLACES_API_KEY),
      },
    ];
  },

  async discoverForCompany(
    params: { companyId: string; provider?: PhoneDiscoveryProvider },
    userId?: string,
    customFetcher?: () => Promise<DiscoveredPhoneCandidate[]>
  ) {
    const company = await prisma.company.findFirst({
      where: { id: params.companyId, deletedAt: null },
    });
    if (!company) {
      throw AppError.notFound('Company not found.');
    }

    const provider = params.provider ?? 'contact_page';
    let candidates: DiscoveredPhoneCandidate[] = [];

    if (customFetcher) {
      candidates = await customFetcher();
    } else if (provider === 'google_places') {
      candidates = await discoverPhonesViaGooglePlaces({
        companyName: company.name,
        country: company.country,
        countryCode: company.countryCode,
      });
    } else if (provider === 'osm') {
      candidates = await discoverPhonesViaOsm({
        companyName: company.name,
        country: company.country,
        countryCode: company.countryCode,
      });
    } else {
      candidates = await discoverPhonesFromWebsite(company.websiteUrl, company.countryCode);
    }

    let createdCount = 0;
    let duplicatesSkipped = 0;

    for (const c of candidates) {
      const existing = await prisma.contact.findFirst({
        where: { companyId: company.id, workPhone: c.e164 },
      });

      if (existing) {
        duplicatesSkipped += 1;
        continue;
      }

      await prisma.contact.create({
        data: {
          companyId: company.id,
          displayName: `${company.name} (${c.contactType})`,
          workPhone: c.e164,
          phoneCountryCode: c.countryCode,
          phoneFormatted: c.international,
          emailType: c.contactType as EmailType,
          sourceUrl: c.sourceUrl,
          providerCode: c.providerCode,
          verificationStatus: c.verificationStatus as VerificationStatus,
          discoveredAt: new Date(),
        },
      });
      createdCount += 1;
    }

    await activityRepository.create({
      entityType: 'Company',
      entityId: company.id,
      action: 'PHONES_DISCOVERED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: {
        provider,
        found: candidates.length,
        created: createdCount,
        duplicates: duplicatesSkipped,
      },
    });

    return {
      companyId: company.id,
      provider,
      foundCount: candidates.length,
      createdCount,
      duplicatesSkipped,
      phones: candidates,
    };
  },

  async getHistory(companyId?: string) {
    return prisma.activityLog.findMany({
      where: {
        action: 'PHONES_DISCOVERED',
        ...(companyId ? { entityId: companyId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  },
};
