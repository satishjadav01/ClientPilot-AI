import { Prisma, VerificationStatus } from '@prisma/client';
import type { VerificationStatsResponse } from '@clientpilot/shared';
import { env } from '../config/env.js';
import { verifyEmailAddress, type MxResolver } from '../contact-verification/email-verifier.js';
import { verifyPhoneNumber } from '../contact-verification/phone-verifier.js';
import {
  VERIFICATION_DISCLAIMERS,
  type EmailProviderAdapter,
  type EmailVerificationResult,
  type EngineVerificationStatus,
  type PhoneProviderAdapter,
  type PhoneVerificationResult,
} from '../contact-verification/types.js';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { AppError } from '../utils/app-error.js';

export interface VerifyContactOptions {
  targetType?: 'EMAIL' | 'PHONE' | 'BOTH';
  force?: boolean;
  ttlHours?: number;
  mxResolver?: MxResolver;
  emailProvider?: EmailProviderAdapter | null;
  phoneProvider?: PhoneProviderAdapter | null;
  maxAttempts?: number;
  baseDelayMs?: number;
}

export function combineVerificationStatuses(
  statuses: EngineVerificationStatus[]
): EngineVerificationStatus {
  if (statuses.length === 0) return 'UNVERIFIED';
  if (statuses.every((s) => s === 'INVALID')) return 'INVALID';
  if (statuses.some((s) => s === 'INVALID' || s === 'RISKY')) return 'RISKY';
  if (statuses.some((s) => s === 'UNKNOWN')) return 'UNKNOWN';
  if (statuses.every((s) => s === 'VERIFIED')) return 'VERIFIED';
  return 'UNVERIFIED';
}

function normalizeStatusBucket(
  status: VerificationStatus
): 'VERIFIED' | 'UNVERIFIED' | 'INVALID' | 'RISKY' | 'UNKNOWN' {
  if (status === 'VERIFIED') return 'VERIFIED';
  if (status === 'INVALID') return 'INVALID';
  if (status === 'RISKY') return 'RISKY';
  if (status === 'UNKNOWN' || status === 'UNREACHABLE') return 'UNKNOWN';
  return 'UNVERIFIED';
}

export const contactVerificationService = {
  getProviders() {
    return {
      emailProviders: [
        {
          code: 'dns_mx',
          name: 'Syntax, Domain & DNS MX Validator',
          configured: true,
        },
        {
          code: 'hunter_verifier',
          name: 'Hunter.io Email Verifier API',
          configured: Boolean(env.HUNTER_API_KEY),
        },
        {
          code: 'custom_email_verifier',
          name: 'Custom Email Verification API',
          configured: Boolean(env.EMAIL_VERIFICATION_PROVIDER_URL),
        },
      ],
      phoneProviders: [
        {
          code: 'libphonenumber',
          name: 'International Format & Country Code Validator',
          configured: true,
        },
        {
          code: 'custom_phone_verifier',
          name: 'Custom Phone Verification API',
          configured: Boolean(env.PHONE_VERIFICATION_PROVIDER_URL),
        },
      ],
      disclaimers: VERIFICATION_DISCLAIMERS,
    };
  },

  async verifyContact(
    contactId: string,
    options: VerifyContactOptions = {},
    userId?: string
  ) {
    const contact = await prisma.contact.findFirst({
      where: { id: contactId, deletedAt: null },
      include: {
        company: { select: { id: true, name: true, domain: true, countryCode: true } },
        verifications: { orderBy: { checkedAt: 'desc' }, take: 5 },
      },
    });

    if (!contact) {
      throw AppError.notFound('Contact not found.');
    }

    const targetType = options.targetType ?? 'BOTH';
    const ttlHours = options.ttlHours ?? env.VERIFICATION_CACHE_TTL_HOURS;
    const ttlCutoff = new Date(Date.now() - ttlHours * 60 * 60 * 1000);

    const shouldVerifyEmail =
      (targetType === 'EMAIL' || targetType === 'BOTH') && Boolean(contact.businessEmail);
    const shouldVerifyPhone =
      (targetType === 'PHONE' || targetType === 'BOTH') && Boolean(contact.workPhone);

    if (!shouldVerifyEmail && !shouldVerifyPhone) {
      return {
        contactId: contact.id,
        status: contact.verificationStatus as EngineVerificationStatus,
        source: contact.verificationSource ?? 'none',
        verifiedAt: contact.verifiedAt?.toISOString() ?? null,
        skipped: true,
        reason: 'NO_VERIFIABLE_FIELDS',
        emailResult: null,
        phoneResult: null,
        disclaimers: VERIFICATION_DISCLAIMERS,
      };
    }

    // Avoid repeated unnecessary verification requests within TTL when target values haven't changed
    if (!options.force && contact.verifiedAt && contact.verifiedAt >= ttlCutoff) {
      const currentStatus = normalizeStatusBucket(contact.verificationStatus);
      if (currentStatus !== 'UNVERIFIED' && currentStatus !== 'UNKNOWN') {
        const recentEmailCheck = shouldVerifyEmail
          ? contact.verifications.find(
              (v) =>
                v.targetType === 'EMAIL' &&
                v.targetValue === contact.businessEmail?.toLowerCase().trim() &&
                v.checkedAt >= ttlCutoff
            )
          : true;
        const recentPhoneCheck = shouldVerifyPhone
          ? contact.verifications.find(
              (v) =>
                v.targetType === 'PHONE' &&
                v.targetValue === contact.workPhone?.trim() &&
                v.checkedAt >= ttlCutoff
            )
          : true;

        if (recentEmailCheck && recentPhoneCheck) {
          return {
            contactId: contact.id,
            status: currentStatus,
            source: contact.verificationSource ?? 'cached',
            verifiedAt: contact.verifiedAt.toISOString(),
            skipped: true,
            reason: 'RECENTLY_VERIFIED',
            emailResult: null,
            phoneResult: null,
            disclaimers: VERIFICATION_DISCLAIMERS,
          };
        }
      }
    }

    let emailResult: EmailVerificationResult | null = null;
    let phoneResult: PhoneVerificationResult | null = null;
    const statuses: EngineVerificationStatus[] = [];
    const sources: string[] = [];
    const now = new Date();

    if (shouldVerifyEmail && contact.businessEmail) {
      emailResult = await verifyEmailAddress(contact.businessEmail, {
        mxResolver: options.mxResolver,
        providerAdapter: options.emailProvider,
        maxAttempts: options.maxAttempts,
        baseDelayMs: options.baseDelayMs,
      });
      statuses.push(emailResult.status);
      sources.push(emailResult.source);

      await prisma.contactVerification.create({
        data: {
          contactId: contact.id,
          targetType: 'EMAIL',
          targetValue: emailResult.email,
          status: emailResult.status as VerificationStatus,
          method: emailResult.method,
          source: emailResult.source,
          syntaxValid: emailResult.syntaxValid,
          domainValid: emailResult.domainValid,
          mxValid: emailResult.mxValid,
          smtpValid: emailResult.smtpValid,
          disposable: emailResult.disposable,
          roleBased: emailResult.roleBased,
          providerVerified: emailResult.providerVerified,
          attempts: emailResult.attempts,
          reason: emailResult.reason,
          metadata: {
            mxRecords: emailResult.mxRecords,
            disclaimer: emailResult.disclaimer,
          } as Prisma.InputJsonValue,
          checkedAt: now,
        },
      });
    }

    if (shouldVerifyPhone && contact.workPhone) {
      phoneResult = await verifyPhoneNumber(contact.workPhone, {
        defaultCountryCode: contact.phoneCountryCode ?? contact.company?.countryCode,
        expectedCountryCode: contact.company?.countryCode,
        providerAdapter: options.phoneProvider,
        maxAttempts: options.maxAttempts,
        baseDelayMs: options.baseDelayMs,
      });
      statuses.push(phoneResult.status);
      sources.push(phoneResult.source);

      await prisma.contactVerification.create({
        data: {
          contactId: contact.id,
          targetType: 'PHONE',
          targetValue: phoneResult.e164 ?? contact.workPhone,
          status: phoneResult.status as VerificationStatus,
          method: phoneResult.method,
          source: phoneResult.source,
          phoneFormatValid: phoneResult.phoneFormatValid,
          phoneCountryValid: phoneResult.phoneCountryValid,
          phoneCountryCode: phoneResult.countryCode,
          providerVerified: phoneResult.providerVerified,
          attempts: phoneResult.attempts,
          reason: phoneResult.reason,
          metadata: {
            international: phoneResult.international,
            callingCode: phoneResult.callingCode,
            disclaimer: phoneResult.disclaimer,
          } as Prisma.InputJsonValue,
          checkedAt: now,
        },
      });
    }

    const overallStatus = combineVerificationStatuses(statuses);
    const verificationSource = Array.from(new Set(sources)).join('+');

    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        verificationStatus: overallStatus as VerificationStatus,
        verificationSource,
        verifiedAt: now,
        ...(phoneResult?.countryCode ? { phoneCountryCode: phoneResult.countryCode } : {}),
        ...(phoneResult?.international ? { phoneFormatted: phoneResult.international } : {}),
      },
    });

    await activityRepository.create({
      entityType: 'Contact',
      entityId: contact.id,
      action: 'VERIFIED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: {
        status: overallStatus,
        source: verificationSource,
        emailStatus: emailResult?.status ?? null,
        phoneStatus: phoneResult?.status ?? null,
      },
    });

    return {
      contactId: contact.id,
      status: overallStatus,
      source: verificationSource,
      verifiedAt: now.toISOString(),
      skipped: false,
      reason: null,
      emailResult,
      phoneResult,
      disclaimers: VERIFICATION_DISCLAIMERS,
    };
  },

  async verifyBulk(
    params: {
      contactIds?: string[];
      companyId?: string;
      onlyUnverified?: boolean;
      force?: boolean;
      targetType?: 'EMAIL' | 'PHONE' | 'BOTH';
      limit?: number;
      ttlHours?: number;
    },
    options: Omit<VerifyContactOptions, 'targetType' | 'force' | 'ttlHours'> = {},
    userId?: string
  ) {
    const uniqueIds = params.contactIds ? Array.from(new Set(params.contactIds)) : undefined;
    const limit = params.limit ?? 50;

    const where: Prisma.ContactWhereInput = {
      deletedAt: null,
      ...(uniqueIds ? { id: { in: uniqueIds } } : {}),
      ...(params.companyId ? { companyId: params.companyId } : {}),
      ...(params.onlyUnverified && !params.force
        ? { verificationStatus: { in: ['PENDING', 'UNVERIFIED', 'UNKNOWN'] } }
        : {}),
    };

    const contacts = await prisma.contact.findMany({
      where,
      select: { id: true },
      take: uniqueIds ? uniqueIds.length : limit,
      orderBy: [{ createdAt: 'desc' }],
    });

    const results: Array<{
      contactId: string;
      status: string;
      source: string;
      verifiedAt: string | null;
      skipped: boolean;
      reason: string | null;
      error?: string;
    }> = [];

    const concurrency = 5;
    for (let i = 0; i < contacts.length; i += concurrency) {
      const batch = contacts.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(async (c) => {
          try {
            const res = await this.verifyContact(
              c.id,
              {
                ...options,
                targetType: params.targetType ?? 'BOTH',
                force: params.force ?? false,
                ttlHours: params.ttlHours,
              },
              userId
            );
            return {
              contactId: res.contactId,
              status: res.status,
              source: res.source,
              verifiedAt: res.verifiedAt,
              skipped: res.skipped,
              reason: res.reason,
            };
          } catch (err) {
            return {
              contactId: c.id,
              status: 'UNKNOWN',
              source: 'error',
              verifiedAt: null,
              skipped: false,
              reason: 'VERIFICATION_ERROR',
              error: err instanceof Error ? err.message : 'Verification failed',
            };
          }
        })
      );
      results.push(...batchResults);
    }

    const statusCounts = {
      VERIFIED: 0,
      UNVERIFIED: 0,
      INVALID: 0,
      RISKY: 0,
      UNKNOWN: 0,
    };

    let skippedCount = 0;
    let failedCount = 0;

    for (const r of results) {
      if (r.skipped) skippedCount += 1;
      if (r.error) failedCount += 1;
      const bucket = r.status in statusCounts ? (r.status as keyof typeof statusCounts) : 'UNKNOWN';
      statusCounts[bucket] += 1;
    }

    return {
      requestedCount: contacts.length,
      processedCount: results.length - skippedCount,
      skippedCount,
      failedCount,
      statusCounts,
      results,
      disclaimers: VERIFICATION_DISCLAIMERS,
    };
  },

  async getStats(companyId?: string): Promise<VerificationStatsResponse> {
    const contactWhere: Prisma.ContactWhereInput = {
      deletedAt: null,
      ...(companyId ? { companyId } : {}),
    };

    const verificationWhere: Prisma.ContactVerificationWhereInput = companyId
      ? { contact: { companyId, deletedAt: null } }
      : { contact: { deletedAt: null } };

    const [
      statusGroups,
      emailTotal,
      emailMxValid,
      emailDisposable,
      emailRoleBased,
      phoneTotal,
      phoneFormatValid,
      phoneCountryValid,
      sourceGroups,
    ] = await Promise.all([
      prisma.contact.groupBy({
        by: ['verificationStatus'],
        where: contactWhere,
        _count: { _all: true },
      }),
      prisma.contactVerification.count({
        where: { ...verificationWhere, targetType: 'EMAIL' },
      }),
      prisma.contactVerification.count({
        where: { ...verificationWhere, targetType: 'EMAIL', mxValid: true },
      }),
      prisma.contactVerification.count({
        where: { ...verificationWhere, targetType: 'EMAIL', disposable: true },
      }),
      prisma.contactVerification.count({
        where: { ...verificationWhere, targetType: 'EMAIL', roleBased: true },
      }),
      prisma.contactVerification.count({
        where: { ...verificationWhere, targetType: 'PHONE' },
      }),
      prisma.contactVerification.count({
        where: { ...verificationWhere, targetType: 'PHONE', phoneFormatValid: true },
      }),
      prisma.contactVerification.count({
        where: { ...verificationWhere, targetType: 'PHONE', phoneCountryValid: true },
      }),
      prisma.contactVerification.groupBy({
        by: ['source'],
        where: verificationWhere,
        _count: { _all: true },
        orderBy: { _count: { source: 'desc' } },
        take: 10,
      }),
    ]);

    const byStatus = {
      VERIFIED: 0,
      UNVERIFIED: 0,
      INVALID: 0,
      RISKY: 0,
      UNKNOWN: 0,
    };

    let totalContacts = 0;
    for (const g of statusGroups) {
      const count = g._count._all;
      totalContacts += count;
      const bucket = normalizeStatusBucket(g.verificationStatus);
      byStatus[bucket] += count;
    }

    const verificationRate =
      totalContacts > 0 ? Math.round((byStatus.VERIFIED / totalContacts) * 100) : 0;

    return {
      totalContacts,
      byStatus,
      verificationRate,
      emailChecks: {
        total: emailTotal,
        mxValid: emailMxValid,
        disposable: emailDisposable,
        roleBased: emailRoleBased,
      },
      phoneChecks: {
        total: phoneTotal,
        formatValid: phoneFormatValid,
        countryValid: phoneCountryValid,
      },
      sources: sourceGroups.map((s) => ({
        source: s.source,
        count: s._count._all,
      })),
      disclaimers: VERIFICATION_DISCLAIMERS,
    };
  },

  async listHistory(query: {
    contactId?: string;
    targetType?: 'EMAIL' | 'PHONE';
    status?: VerificationStatus;
    limit?: number;
  }) {
    const rows = await prisma.contactVerification.findMany({
      where: {
        ...(query.contactId ? { contactId: query.contactId } : {}),
        ...(query.targetType ? { targetType: query.targetType } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { checkedAt: 'desc' },
      take: query.limit ?? 25,
      include: {
        contact: {
          select: { id: true, displayName: true, businessEmail: true, workPhone: true },
        },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      contactId: r.contactId,
      targetType: r.targetType,
      targetValue: r.targetValue,
      status: r.status,
      method: r.method,
      source: r.source,
      syntaxValid: r.syntaxValid,
      domainValid: r.domainValid,
      mxValid: r.mxValid,
      smtpValid: r.smtpValid,
      disposable: r.disposable,
      roleBased: r.roleBased,
      phoneFormatValid: r.phoneFormatValid,
      phoneCountryValid: r.phoneCountryValid,
      phoneCountryCode: r.phoneCountryCode,
      providerVerified: r.providerVerified,
      attempts: r.attempts,
      reason: r.reason,
      checkedAt: r.checkedAt.toISOString(),
      contact: r.contact,
    }));
  },
};
