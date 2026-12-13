import { EmailType, VerificationStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { discoverEmailsViaApollo } from '../email-discovery/apollo.adapter.js';
import { analyzeCompanyContactPages } from '../email-discovery/contact-page-analyzer.js';
import { discoverEmailsViaHunter } from '../email-discovery/hunter.adapter.js';
import type { DiscoveredEmailCandidate } from '../email-discovery/types.js';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { AppError } from '../utils/app-error.js';

export type EmailDiscoveryProvider = 'contact_page' | 'hunter' | 'apollo';

export const emailDiscoveryService = {
  getProviders() {
    return [
      {
        code: 'contact_page',
        name: 'Company Contact-Page Analyzer',
        configured: true,
      },
      {
        code: 'hunter',
        name: 'Hunter.io Domain Search API',
        configured: Boolean(env.HUNTER_API_KEY),
      },
      {
        code: 'apollo',
        name: 'Apollo.io People Search API',
        configured: Boolean(env.APOLLO_API_KEY),
      },
    ];
  },

  async discoverForCompany(
    params: { companyId: string; provider?: EmailDiscoveryProvider },
    userId?: string,
    customFetcher?: (domain: string, websiteUrl: string) => Promise<DiscoveredEmailCandidate[]>
  ) {
    const company = await prisma.company.findFirst({
      where: { id: params.companyId, deletedAt: null },
    });
    if (!company) {
      throw AppError.notFound('Company not found.');
    }

    const provider = params.provider ?? 'contact_page';
    let candidates: DiscoveredEmailCandidate[] = [];

    if (customFetcher) {
      candidates = await customFetcher(company.domain, company.websiteUrl);
    } else if (provider === 'hunter') {
      candidates = await discoverEmailsViaHunter(company.domain);
    } else if (provider === 'apollo') {
      candidates = await discoverEmailsViaApollo(company.domain);
    } else {
      candidates = await analyzeCompanyContactPages(company.websiteUrl, company.domain);
    }

    let createdCount = 0;
    let skippedCount = 0;

    for (const c of candidates) {
      const existing = await prisma.contact.findFirst({
        where: { companyId: company.id, businessEmail: c.email },
      });

      if (existing) {
        skippedCount += 1;
        continue;
      }

      await prisma.contact.create({
        data: {
          companyId: company.id,
          displayName: c.displayName,
          jobTitle: c.jobTitle ?? null,
          businessEmail: c.email,
          emailType: c.emailType as EmailType,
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
      action: 'EMAILS_DISCOVERED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: {
        provider,
        found: candidates.length,
        created: createdCount,
        duplicates: skippedCount,
      },
    });

    return {
      companyId: company.id,
      domain: company.domain,
      provider,
      foundCount: candidates.length,
      createdCount,
      duplicatesSkipped: skippedCount,
      contacts: candidates,
    };
  },
};
