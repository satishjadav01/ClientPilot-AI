import { AgentStatus, AuditStatus, Prisma } from '@prisma/client';
import type { WebsiteAnalysisStatsDTO } from '@clientpilot/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { websiteAuditRepository } from '../repositories/website-audit.repository.js';
import { AppError } from '../utils/app-error.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

interface FastApiAuditResponse {
  url: string;
  status?: 'COMPLETED' | 'FAILED' | 'BLOCKED';
  http_status: number | null;
  ssl_valid: boolean;
  mobile_friendly: boolean;
  load_time_ms: number;
  tech_stack: string[];
  seo_score: number;
  findings: Record<string, unknown>;
  issues?: Array<Record<string, unknown>>;
  opportunities?: Array<Record<string, unknown>>;
  screenshot_base64?: string | null;
  error_message?: string | null;
}

interface FastApiScoreResponse {
  overall_score: number;
  icp_fit_score: number;
  intent_score: number;
  contactability_score: number;
  rationale: string;
  scored_by_model: string;
}

export const aiAnalysisService = {
  async listAudits(query: {
    page?: number;
    limit?: number;
    companyId?: string;
    status?: AuditStatus;
    search?: string;
  }) {
    const { page, limit, skip, search } = normalizePagination(query, ['auditedAt']);
    const where: Prisma.WebsiteAuditWhereInput = {
      ...(query.companyId ? { companyId: query.companyId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { url: { contains: search, mode: 'insensitive' } },
              { company: { name: { contains: search, mode: 'insensitive' } } },
              { company: { domain: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const { total, items } = await websiteAuditRepository.findMany({ where, skip, take: limit });
    return { items, meta: buildPaginationMeta(total, page, limit) };
  },

  async getAuditById(id: string) {
    const audit = await websiteAuditRepository.findById(id);
    if (!audit) throw AppError.notFound('Website audit not found.');
    return audit;
  },

  async getAuditStats(): Promise<WebsiteAnalysisStatsDTO> {
    const [
      totalAudits,
      completedAudits,
      failedAudits,
      blockedAudits,
      mobileFriendlyCount,
      sslValidCount,
      seoAgg,
    ] = await Promise.all([
      prisma.websiteAudit.count(),
      prisma.websiteAudit.count({ where: { status: AuditStatus.COMPLETED } }),
      prisma.websiteAudit.count({ where: { status: AuditStatus.FAILED } }),
      prisma.websiteAudit.count({ where: { status: AuditStatus.BLOCKED } }),
      prisma.websiteAudit.count({ where: { mobileFriendly: true } }),
      prisma.websiteAudit.count({ where: { sslValid: true } }),
      prisma.websiteAudit.aggregate({
        _avg: { seoScore: true },
        where: { status: AuditStatus.COMPLETED, seoScore: { not: null } },
      }),
    ]);

    return {
      totalAudits,
      completedAudits,
      failedAudits,
      blockedAudits,
      averageSeoScore: Math.round(seoAgg._avg.seoScore ?? 0),
      mobileFriendlyCount,
      sslValidCount,
    };
  },

  async runWebsiteAudit(
    params: {
      companyId: string;
      url?: string;
      discoveryJobId?: string;
      captureScreenshot?: boolean;
    },
    userId?: string
  ) {
    const company = await prisma.company.findFirst({
      where: { id: params.companyId, deletedAt: null },
    });
    if (!company) throw AppError.notFound('Company not found.');

    const targetUrl = params.url ?? company.websiteUrl;
    const start = Date.now();

    const aiRes = await fetch(`${env.AI_SERVICE_URL}/api/v1/website/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: targetUrl,
        capture_screenshot: params.captureScreenshot ?? true,
      }),
    });

    if (!aiRes.ok) {
      throw AppError.serviceUnavailable(`AI Service returned HTTP ${aiRes.status}`);
    }

    const auditData = (await aiRes.json()) as FastApiAuditResponse;
    const auditStatus = (auditData.status ?? 'COMPLETED') as AuditStatus;

    const savedAudit = await websiteAuditRepository.create({
      company: { connect: { id: company.id } },
      ...(params.discoveryJobId ? { discoveryJob: { connect: { id: params.discoveryJobId } } } : {}),
      url: auditData.url,
      status: auditStatus,
      httpStatus: auditData.http_status,
      sslValid: auditData.ssl_valid,
      mobileFriendly: auditData.mobile_friendly,
      loadTimeMs: auditData.load_time_ms,
      techStack: auditData.tech_stack as Prisma.InputJsonValue,
      seoScore: auditData.seo_score,
      findings: auditData.findings as Prisma.InputJsonValue,
      issues: (auditData.issues ?? []) as Prisma.InputJsonValue,
      opportunities: (auditData.opportunities ?? []) as Prisma.InputJsonValue,
      screenshotBase64: auditData.screenshot_base64 ?? null,
      errorMessage: auditData.error_message ?? null,
    });

    await prisma.agentExecution.create({
      data: {
        discoveryJobId: params.discoveryJobId,
        agentName: 'website-auditor',
        taskType: 'WEBSITE_AUDIT',
        status: auditStatus === AuditStatus.COMPLETED ? AgentStatus.SUCCEEDED : AgentStatus.FAILED,
        durationMs: Date.now() - start,
        completedAt: new Date(),
        errorMessage: auditData.error_message ?? null,
        outputSummary: { auditId: savedAudit.id, seoScore: savedAudit.seoScore, status: auditStatus },
      },
    });

    await activityRepository.create({
      entityType: 'WebsiteAudit',
      entityId: savedAudit.id,
      action: 'AUDITED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return savedAudit;
  },

  async scoreLead(params: { leadId: string; requirementId?: string }, userId?: string) {
    const lead = await prisma.clientLead.findFirst({
      where: { id: params.leadId, deletedAt: null },
      include: {
        company: {
          include: {
            websiteAudits: { orderBy: { auditedAt: 'desc' }, take: 1 },
          },
        },
        contacts: { where: { deletedAt: null } },
      },
    });

    if (!lead) throw AppError.notFound('Lead not found.');

    const requirement = params.requirementId
      ? await prisma.clientRequirement.findFirst({
          where: { id: params.requirementId, deletedAt: null },
        })
      : null;

    const hasVerifiedEmail = lead.contacts.some((c) => c.verificationStatus === 'VERIFIED');
    const hasPhone = lead.contacts.some((c) => Boolean(c.workPhone));
    const latestAudit = lead.company.websiteAudits[0];

    const aiRes = await fetch(`${env.AI_SERVICE_URL}/api/v1/leads/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_name: lead.company.name,
        country: lead.country,
        industry: lead.industry,
        target_countries: requirement?.targetCountries ?? [],
        target_industries: requirement?.targetIndustries ?? [],
        has_verified_email: hasVerifiedEmail,
        has_phone: hasPhone,
        ssl_valid: latestAudit?.sslValid ?? true,
        seo_score: latestAudit?.seoScore ?? null,
      }),
    });

    if (!aiRes.ok) {
      throw AppError.serviceUnavailable(`AI Service returned HTTP ${aiRes.status}`);
    }

    const scored = (await aiRes.json()) as FastApiScoreResponse;

    const savedScore = await prisma.leadScore.create({
      data: {
        leadId: lead.id,
        companyId: lead.companyId,
        requirementId: requirement?.id,
        overallScore: scored.overall_score,
        icpFitScore: scored.icp_fit_score,
        intentScore: scored.intent_score,
        contactabilityScore: scored.contactability_score,
        rationale: scored.rationale,
        scoredByModel: scored.scored_by_model,
      },
    });

    await activityRepository.create({
      entityType: 'LeadScore',
      entityId: savedScore.id,
      action: 'SCORED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return savedScore;
  },
};
