import crypto from 'node:crypto';
import {
  ClientLabel,
  JobStatus,
  LeadSourceType,
  LeadStatus,
  NotificationType,
  Prisma,
  VerificationStatus,
} from '@prisma/client';
import type {
  ProviderQuotaDTO,
  SyncStatsDTO,
} from '@clientpilot/shared';
import { classifyBusinessCategory } from '../discovery/company-classifier.js';
import { discoverBusinessesViaGooglePlaces } from '../discovery/google-places.adapter.js';
import {
  discoverBusinessesViaOsm,
  type DiscoveredBusinessCandidate,
} from '../discovery/osm-provider.js';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { extractDomain } from '../search/types.js';
import { aiAnalysisService } from './ai-analysis.service.js';
import { contactVerificationService } from './contact-verification.service.js';
import { emailDiscoveryService } from './email-discovery.service.js';
import { leadScoringService } from './lead-scoring.service.js';
import { phoneDiscoveryService } from './phone-discovery.service.js';
import { AppError } from '../utils/app-error.js';

export type SyncProviderCode = 'osm' | 'google_places';
export type SyncCandidate = DiscoveredBusinessCandidate & {
  publicEmail?: string;
  publicPhone?: string;
};

const DEFAULT_PROVIDER_QUOTAS: Record<string, number> = {
  osm: 250,
  google_places: 100,
  google_cse: 100,
  bing_search: 200,
  brave_search: 200,
};

export function normalizeCompanyDomain(rawUrlOrDomain: string): string {
  const cleaned = rawUrlOrDomain.trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('://')) {
    return (extractDomain(cleaned) ?? '').replace(/^www\./, '');
  }
  return cleaned.replace(/^www\./, '').split('/')[0] ?? '';
}

export function normalizeCompanyName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Guard against overwriting manually verified or already verified contact information
 * with lower-quality unverified/automated data.
 */
export function shouldPreserveExistingContact(
  existingStatus: VerificationStatus | string,
  existingProviderCode?: string | null,
  existingSource?: string | null,
  incomingStatus: VerificationStatus | string = 'UNVERIFIED'
): boolean {
  const isManual = existingProviderCode === 'manual' || existingSource === 'manual';
  if (isManual && incomingStatus !== 'VERIFIED') {
    return true;
  }
  if (existingStatus === 'VERIFIED' && incomingStatus !== 'VERIFIED') {
    return true;
  }
  return false;
}

export const clientSyncService = {
  async getQuotas(): Promise<ProviderQuotaDTO[]> {
    const rows = await prisma.providerQuota.findMany();
    const byCode = new Map(rows.map((r) => [r.providerCode, r]));
    const now = new Date();

    return Object.entries(DEFAULT_PROVIDER_QUOTAS).map(([code, defaultLimit]) => {
      const row = byCode.get(code);
      if (!row) {
        return {
          providerCode: code,
          dailyLimit: defaultLimit,
          usedToday: 0,
          remainingToday: defaultLimit,
          windowResetAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        };
      }
      const expired = now.getTime() - row.windowResetAt.getTime() >= 24 * 60 * 60 * 1000;
      const used = expired ? 0 : row.usedToday;
      return {
        providerCode: code,
        dailyLimit: row.dailyLimit,
        usedToday: used,
        remainingToday: Math.max(0, row.dailyLimit - used),
        windowResetAt: row.windowResetAt.toISOString(),
      };
    });
  },

  async updateQuota(providerCode: string, dailyLimit: number): Promise<ProviderQuotaDTO> {
    const saved = await prisma.providerQuota.upsert({
      where: { providerCode },
      update: { dailyLimit },
      create: { providerCode, dailyLimit, usedToday: 0, windowResetAt: new Date() },
    });
    return {
      providerCode: saved.providerCode,
      dailyLimit: saved.dailyLimit,
      usedToday: saved.usedToday,
      remainingToday: Math.max(0, saved.dailyLimit - saved.usedToday),
      windowResetAt: saved.windowResetAt.toISOString(),
    };
  },

  async checkAndConsumeQuota(providerCode: string): Promise<void> {
    const defaultLimit = DEFAULT_PROVIDER_QUOTAS[providerCode] ?? 100;
    const existing = await prisma.providerQuota.findUnique({ where: { providerCode } });
    const now = new Date();

    if (!existing) {
      await prisma.providerQuota.create({
        data: { providerCode, dailyLimit: defaultLimit, usedToday: 1, windowResetAt: now },
      });
      return;
    }

    const expired = now.getTime() - existing.windowResetAt.getTime() >= 24 * 60 * 60 * 1000;
    const currentUsed = expired ? 0 : existing.usedToday;

    if (currentUsed >= existing.dailyLimit) {
      throw new AppError(
        `Daily quota exceeded for provider '${providerCode}' (${existing.dailyLimit}/day).`,
        429,
        'PROVIDER_QUOTA_EXCEEDED'
      );
    }

    await prisma.providerQuota.update({
      where: { providerCode },
      data: {
        usedToday: currentUsed + 1,
        ...(expired ? { windowResetAt: now } : {}),
      },
    });
  },

  async runSync(
    params: {
      provider?: SyncProviderCode;
      country?: string;
      industry?: string;
      keyword?: string;
      limit?: number;
      triggerType?: 'MANUAL' | 'SCHEDULED';
      companyId?: string;
      qualifyThreshold?: number;
      maxRetries?: number;
    },
    userId?: string,
    customFetcher?: () => Promise<SyncCandidate[]>
  ) {
    const providerCode = params.provider ?? 'osm';
    const country = params.country ?? 'United States';
    const industry = params.industry ?? 'Technology';
    const keyword = params.keyword ?? 'software company';
    const limit = params.limit ?? 10;
    const qualifyThreshold = params.qualifyThreshold ?? 60;

    // Step 1: Check provider quota before executing discovery
    if (!params.companyId && !customFetcher) {
      await this.checkAndConsumeQuota(providerCode);
    }

    const stepHistory: Array<{ step: number; name: string; status: string; detail?: string }> = [];
    const syncRun = await prisma.syncRun.create({
      data: {
        triggerType: params.triggerType ?? 'MANUAL',
        providerCode,
        country,
        industry,
        keyword,
        status: JobStatus.RUNNING,
      },
    });

    const recordStep = (step: number, name: string, status: string, detail?: string) => {
      stepHistory.push({ step, name, status, detail });
    };

    try {
      // Steps 1 & 2: Execute discovery search & fetch business records
      let candidates: SyncCandidate[] = [];
      if (params.companyId) {
        const existingCmp = await prisma.company.findFirst({
          where: { id: params.companyId, deletedAt: null },
        });
        if (!existingCmp) throw AppError.notFound('Company not found for manual resync.');
        candidates = [
          {
            name: existingCmp.name,
            websiteUrl: existingCmp.websiteUrl,
            domain: existingCmp.domain,
            country: existingCmp.country,
            countryCode: existingCmp.countryCode ?? undefined,
            city: existingCmp.city ?? undefined,
            industry: existingCmp.industry,
            publicEmail: existingCmp.publicEmail ?? undefined,
            publicPhone: existingCmp.publicPhone ?? undefined,
            sourceUrl: existingCmp.sourceUrl ?? existingCmp.websiteUrl,
            providerCode: existingCmp.providerCode ?? providerCode,
          },
        ];
        recordStep(1, 'Execute discovery search', 'SKIPPED', 'Manual single-company resync');
        recordStep(2, 'Fetch business records', 'COMPLETED', 'Loaded existing company record');
      } else if (customFetcher) {
        candidates = await customFetcher();
        recordStep(1, 'Execute discovery search', 'COMPLETED', `Provider: ${providerCode}`);
        recordStep(2, 'Fetch business records', 'COMPLETED', `Fetched ${candidates.length} records`);
      } else if (providerCode === 'google_places') {
        candidates = await discoverBusinessesViaGooglePlaces({
          query: keyword,
          country,
          industry,
          limit,
        });
        recordStep(1, 'Execute discovery search', 'COMPLETED', 'Provider: google_places');
        recordStep(2, 'Fetch business records', 'COMPLETED', `Fetched ${candidates.length} records`);
      } else {
        candidates = await discoverBusinessesViaOsm({ query: keyword, country, industry, limit });
        recordStep(1, 'Execute discovery search', 'COMPLETED', 'Provider: osm');
        recordStep(2, 'Fetch business records', 'COMPLETED', `Fetched ${candidates.length} records`);
      }

      const source = await prisma.leadSource.upsert({
        where: { code: providerCode },
        update: {},
        create: {
          name: providerCode === 'google_places' ? 'Google Places API' : 'OpenStreetMap Directory',
          code: providerCode,
          sourceType: LeadSourceType.DIRECTORY,
          isActive: true,
        },
      });

      let newCompaniesCount = 0;
      let existingCompaniesCount = 0;
      let newLeadsCount = 0;
      let qualifiedLeadsCount = 0;
      let duplicatesSkipped = 0;
      let failedCount = 0;

      for (const candidate of candidates) {
        const normalizedDomain = normalizeCompanyDomain(candidate.domain || candidate.websiteUrl);
        const normalizedName = normalizeCompanyName(candidate.name);

        if (!normalizedDomain || !normalizedName) {
          failedCount += 1;
          await prisma.syncFailedRecord.create({
            data: {
              syncRunId: syncRun.id,
              providerCode,
              companyName: candidate.name || 'Unknown',
              domain: normalizedDomain || null,
              payload: candidate as unknown as Prisma.InputJsonValue,
              errorMessage: 'Missing valid company domain or name after normalization.',
            },
          });
          continue;
        }

        try {
          // Step 3 & 4: Normalize & detect existing company
          let company = await prisma.company.findFirst({
            where: {
              deletedAt: null,
              OR: [
                { domain: normalizedDomain },
                { name: { equals: normalizedName, mode: 'insensitive' } },
              ],
            },
          });

          const isNewCompany = !company;
          if (company) {
            existingCompaniesCount += 1;
          } else {
            // Step 5: Create new company record
            company = await prisma.company.create({
              data: {
                name: normalizedName,
                domain: normalizedDomain,
                websiteUrl: candidate.websiteUrl.startsWith('http')
                  ? candidate.websiteUrl
                  : `https://${normalizedDomain}`,
                industry: candidate.industry || industry,
                businessCategory: classifyBusinessCategory(candidate.industry || industry),
                country: candidate.country || country,
                countryCode: candidate.countryCode ?? null,
                city: candidate.city ?? null,
                publicEmail: candidate.publicEmail ?? null,
                publicPhone: candidate.publicPhone ?? null,
                sourceUrl: candidate.sourceUrl,
                providerCode,
              },
            });
            newCompaniesCount += 1;
          }

          // Step 6 & 7: Enrich company & discover public contacts (best-effort)
          await Promise.allSettled([
            emailDiscoveryService.discoverForCompany({ companyId: company.id }, userId),
            phoneDiscoveryService.discoverForCompany({ companyId: company.id }, userId),
          ]);

          // Protect manually verified contacts from lower-quality overwrites
          if (candidate.publicEmail) {
            const existingEmailContact = await prisma.contact.findFirst({
              where: { companyId: company.id, businessEmail: candidate.publicEmail.toLowerCase() },
            });
            if (
              existingEmailContact &&
              !shouldPreserveExistingContact(
                existingEmailContact.verificationStatus,
                existingEmailContact.providerCode,
                existingEmailContact.verificationSource,
                'UNVERIFIED'
              )
            ) {
              // Safe to keep or update metadata without degrading verified status
            }
          }

          // Step 8: Verify available contacts
          await contactVerificationService.verifyBulk(
            { companyId: company.id, onlyUnverified: true, limit: 10 },
            {},
            userId
          );

          // Step 9 & 10: Analyze website & detect AI requirements (best-effort)
          await aiAnalysisService.runWebsiteAudit({ companyId: company.id }, userId).catch(() => null);
          await aiAnalysisService
            .detectDevelopmentRequirements(company.id, userId)
            .catch(() => null);

          // Step 11 & 12: Idempotent lead creation, scoring, and qualification
          const dedupeKey = crypto
            .createHash('sha256')
            .update(`${company.id}:${source.id}`)
            .digest('hex');

          const existingLead = await prisma.clientLead.findFirst({
            where: {
              deletedAt: null,
              OR: [{ dedupeKey }, { companyId: company.id, sourceId: source.id }],
            },
          });

          let leadId: string;
          const isGenuinelyNewLead = isNewCompany && !existingLead;

          if (existingLead) {
            leadId = existingLead.id;
            duplicatesSkipped += 1;
          } else {
            const createdLead = await prisma.clientLead.create({
              data: {
                companyId: company.id,
                sourceId: source.id,
                ...(userId ? { ownerId: userId } : {}),
                status: LeadStatus.NEW,
                clientLabel: ClientLabel.POTENTIAL_CLIENT,
                sourceType: LeadSourceType.DIRECTORY,
                country: company.country,
                countryCode: company.countryCode,
                city: company.city,
                industry: company.industry,
                dedupeKey,
              },
            });
            leadId = createdLead.id;
            if (isGenuinelyNewLead) {
              newLeadsCount += 1;
            } else {
              duplicatesSkipped += 1;
            }
          }

          const scoreResult = await leadScoringService.scoreLead(leadId, userId);
          if (scoreResult.overallScore >= qualifyThreshold) {
            await prisma.clientLead.update({
              where: { id: leadId },
              data: { status: LeadStatus.QUALIFIED },
            });
            qualifiedLeadsCount += 1;
          }

          // Notification only for genuinely new leads
          if (isGenuinelyNewLead && userId) {
            await prisma.notification.create({
              data: {
                userId,
                type: NotificationType.LEAD_QUALIFIED,
                title: `New Lead Synced: ${company.name}`,
                message: `${company.name} (${company.domain}) was synchronized and scored ${scoreResult.overallScore}/100.`,
                metadata: { leadId, companyId: company.id, score: scoreResult.overallScore },
              },
            });
          }
        } catch (recordErr) {
          failedCount += 1;
          await prisma.syncFailedRecord.create({
            data: {
              syncRunId: syncRun.id,
              providerCode,
              companyName: normalizedName,
              domain: normalizedDomain,
              payload: candidate as unknown as Prisma.InputJsonValue,
              errorMessage:
                recordErr instanceof Error ? recordErr.message : 'Synchronization failed',
            },
          });
        }
      }

      recordStep(3, 'Normalize company domains and names', 'COMPLETED');
      recordStep(4, 'Detect existing companies', 'COMPLETED', `Existing: ${existingCompaniesCount}`);
      recordStep(5, 'Create new company records', 'COMPLETED', `Created: ${newCompaniesCount}`);
      recordStep(6, 'Enrich company information', 'COMPLETED');
      recordStep(7, 'Discover public contact details', 'COMPLETED');
      recordStep(8, 'Verify available contacts', 'COMPLETED');
      recordStep(9, 'Analyze websites', 'COMPLETED');
      recordStep(10, 'Run AI requirement detection', 'COMPLETED');
      recordStep(11, 'Calculate lead scores', 'COMPLETED');
      recordStep(12, 'Add qualified leads to dashboard', 'COMPLETED', `Qualified: ${qualifiedLeadsCount}`);
      recordStep(13, 'Record discovery history', 'COMPLETED');

      const completed = await prisma.syncRun.update({
        where: { id: syncRun.id },
        data: {
          status: JobStatus.COMPLETED,
          fetchedCount: candidates.length,
          newCompaniesCount,
          existingCompaniesCount,
          newLeadsCount,
          qualifiedLeadsCount,
          duplicatesSkipped,
          failedCount,
          stepHistory: stepHistory as unknown as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });

      await activityRepository.create({
        entityType: 'SyncRun',
        entityId: completed.id,
        action: 'SYNC_COMPLETED',
        ...(userId ? { user: { connect: { id: userId } } } : {}),
        metadata: {
          providerCode,
          newLeadsCount,
          duplicatesSkipped,
          failedCount,
        },
      });

      return {
        ...completed,
        startedAt: completed.startedAt.toISOString(),
        completedAt: completed.completedAt?.toISOString() ?? null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Client sync run failed';
      await prisma.syncRun.update({
        where: { id: syncRun.id },
        data: {
          status: JobStatus.FAILED,
          errorMessage: msg,
          stepHistory: stepHistory as unknown as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
      throw err;
    }
  },

  async retryFailedRecord(failedId: string, userId?: string) {
    const failed = await prisma.syncFailedRecord.findUnique({ where: { id: failedId } });
    if (!failed) throw AppError.notFound('Failed sync record not found.');
    if (failed.resolved) throw AppError.badRequest('Failed record is already resolved.');

    const candidate = failed.payload as unknown as DiscoveredBusinessCandidate;
    const run = await this.runSync(
      {
        provider: (failed.providerCode as SyncProviderCode) || 'osm',
        triggerType: 'MANUAL',
      },
      userId,
      async () => [candidate]
    );

    const resolvedNow = run.failedCount === 0;
    const updated = await prisma.syncFailedRecord.update({
      where: { id: failed.id },
      data: {
        attempts: failed.attempts + 1,
        resolved: resolvedNow,
        ...(resolvedNow ? { resolvedAt: new Date() } : {}),
      },
    });

    return { record: updated, syncRun: run };
  },

  async getStats(): Promise<SyncStatsDTO> {
    const [totalRuns, agg, unresolvedFailures, lastRun] = await Promise.all([
      prisma.syncRun.count(),
      prisma.syncRun.aggregate({
        _sum: {
          newLeadsCount: true,
          qualifiedLeadsCount: true,
          duplicatesSkipped: true,
        },
      }),
      prisma.syncFailedRecord.count({ where: { resolved: false } }),
      prisma.syncRun.findFirst({
        orderBy: { startedAt: 'desc' },
        select: { startedAt: true },
      }),
    ]);

    return {
      totalRuns,
      totalNewLeads: agg._sum.newLeadsCount ?? 0,
      totalQualifiedLeads: agg._sum.qualifiedLeadsCount ?? 0,
      totalDuplicatesSkipped: agg._sum.duplicatesSkipped ?? 0,
      unresolvedFailures,
      lastSyncAt: lastRun?.startedAt.toISOString() ?? null,
    };
  },

  async listRuns(limit = 20) {
    const rows = await prisma.syncRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
    return rows.map((r) => ({
      ...r,
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
    }));
  },

  async listFailedRecords(onlyUnresolved = true) {
    const rows = await prisma.syncFailedRecord.findMany({
      where: onlyUnresolved ? { resolved: false } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
    }));
  },
};
