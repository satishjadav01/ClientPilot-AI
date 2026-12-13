import { AgentStatus, AuditStatus, Prisma } from '@prisma/client';
import type { WebsiteAnalysisStatsDTO } from '@clientpilot/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { websiteAuditRepository } from '../repositories/website-audit.repository.js';
import { AppError } from '../utils/app-error.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

interface FastApiDetectedTech {
  name: string;
  category: string;
  source: string;
  confidence: string;
  confidence_score: number;
  indicator_only?: boolean;
  note?: string | null;
  detected_at?: string;
}

interface FastApiAuditResponse {
  url: string;
  status?: 'COMPLETED' | 'FAILED' | 'BLOCKED';
  http_status: number | null;
  ssl_valid: boolean;
  mobile_friendly: boolean;
  load_time_ms: number;
  tech_stack: string[];
  detected_technologies?: FastApiDetectedTech[];
  seo_score: number;
  findings: Record<string, unknown>;
  issues?: Array<Record<string, unknown>>;
  opportunities?: Array<{ category?: string; title?: string; impact?: string; recommendation?: string }>;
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

    const recentRows = await prisma.websiteAudit.findMany({
      orderBy: { auditedAt: 'desc' },
      take: 30,
      select: { auditedAt: true, seoScore: true },
    });

    const trendMap = new Map<string, { count: number; seoSum: number; seoCount: number }>();
    for (const row of recentRows.slice().reverse()) {
      const label = row.auditedAt.toISOString().slice(5, 10);
      const entry = trendMap.get(label) ?? { count: 0, seoSum: 0, seoCount: 0 };
      entry.count += 1;
      if (row.seoScore !== null) {
        entry.seoSum += row.seoScore;
        entry.seoCount += 1;
      }
      trendMap.set(label, entry);
    }

    const recentTrend = Array.from(trendMap.entries()).map(([label, v]) => ({
      label,
      count: v.count,
      avgSeo: v.seoCount > 0 ? Math.round(v.seoSum / v.seoCount) : 0,
    }));

    const seoDistribution = [
      { label: 'Completed', count: completedAudits },
      { label: 'Blocked', count: blockedAudits },
      { label: 'Failed', count: failedAudits },
      { label: 'Mobile Friendly', count: mobileFriendlyCount },
      { label: 'HTTPS / SSL', count: sslValidCount },
    ];

    return {
      totalAudits,
      completedAudits,
      failedAudits,
      blockedAudits,
      averageSeoScore: Math.round(seoAgg._avg.seoScore ?? 0),
      mobileFriendlyCount,
      sslValidCount,
      recentTrend,
      seoDistribution,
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

    await this.persistDetectedTechnologies(
      company.id,
      company.developmentOpportunities,
      auditData.detected_technologies ?? [],
      auditData.opportunities ?? []
    );

    return savedAudit;
  },

  async persistDetectedTechnologies(
    companyId: string,
    existingOpportunities: string[],
    technologies: FastApiDetectedTech[],
    opportunities: Array<{ title?: string; recommendation?: string }>
  ) {
    for (const tech of technologies) {
      const detectedAt = tech.detected_at ? new Date(tech.detected_at) : new Date();
      await prisma.companyTechnology.upsert({
        where: {
          companyId_name_source: {
            companyId,
            name: tech.name,
            source: tech.source,
          },
        },
        update: {
          category: tech.category,
          confidence: tech.confidence,
          confidenceScore: tech.confidence_score,
          indicatorOnly: Boolean(tech.indicator_only),
          note: tech.note ?? null,
          detectedAt,
        },
        create: {
          companyId,
          name: tech.name,
          category: tech.category,
          source: tech.source,
          confidence: tech.confidence,
          confidenceScore: tech.confidence_score,
          indicatorOnly: Boolean(tech.indicator_only),
          note: tech.note ?? null,
          detectedAt,
        },
      });
    }

    const newOppTitles = opportunities
      .map((o) => o.title?.trim())
      .filter((t): t is string => Boolean(t));

    if (newOppTitles.length > 0) {
      const merged = Array.from(new Set([...existingOpportunities, ...newOppTitles]));
      await prisma.company.update({
        where: { id: companyId },
        data: { developmentOpportunities: merged },
      });
    }
  },

  async detectCompanyTechnologies(companyId: string, url?: string, userId?: string) {
    const company = await prisma.company.findFirst({
      where: { id: companyId, deletedAt: null },
    });
    if (!company) throw AppError.notFound('Company not found.');

    const targetUrl = url ?? company.websiteUrl;
    const aiRes = await fetch(`${env.AI_SERVICE_URL}/api/v1/website/detect-tech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: targetUrl }),
    });

    if (!aiRes.ok) {
      throw AppError.serviceUnavailable(`AI Service returned HTTP ${aiRes.status}`);
    }

    const body = (await aiRes.json()) as {
      url: string;
      status: string;
      technologies: FastApiDetectedTech[];
      opportunities: Array<{ category?: string; title?: string; impact?: string; recommendation?: string }>;
      error_message?: string | null;
    };

    if (body.status === 'COMPLETED') {
      await this.persistDetectedTechnologies(
        company.id,
        company.developmentOpportunities,
        body.technologies ?? [],
        body.opportunities ?? []
      );
    }

    await activityRepository.create({
      entityType: 'Company',
      entityId: company.id,
      action: 'TECH_DETECTED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: {
        status: body.status,
        detectedCount: body.technologies?.length ?? 0,
      },
    });

    return {
      companyId: company.id,
      url: body.url,
      status: body.status,
      technologies: body.technologies ?? [],
      opportunities: body.opportunities ?? [],
      errorMessage: body.error_message ?? null,
    };
  },

  async detectDevelopmentRequirements(companyId: string, userId?: string) {
    const company = await prisma.company.findFirst({
      where: { id: companyId, deletedAt: null },
      include: {
        websiteAudits: { orderBy: { auditedAt: 'desc' }, take: 1 },
        technologies: { orderBy: { confidenceScore: 'desc' } },
        leads: {
          where: { deletedAt: null },
          select: { evidenceSummary: true, notes: true, source: { select: { baseUrl: true } } },
        },
      },
    });
    if (!company) throw AppError.notFound('Company not found.');

    const searchResults = await prisma.searchResult.findMany({
      where: {
        OR: [
          { domain: company.domain },
          { title: { contains: company.name, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 15,
      select: { title: true, snippet: true, sourceUrl: true },
    });

    const publicSnippets = [
      ...searchResults.map((r) => ({
        title: r.title,
        snippet: r.snippet ?? '',
        source_url: r.sourceUrl,
      })),
      ...company.leads
        .filter((l) => Boolean(l.evidenceSummary || l.notes))
        .map((l) => ({
          title: `${company.name} lead evidence`,
          snippet: [l.evidenceSummary, l.notes].filter(Boolean).join(' '),
          source_url: company.sourceUrl ?? company.websiteUrl,
        })),
    ];

    const latestAudit = company.websiteAudits[0];

    const aiRes = await fetch(`${env.AI_SERVICE_URL}/api/v1/requirements/detect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_name: company.name,
        website_url: company.websiteUrl,
        description: company.description,
        audit_status: latestAudit?.status ?? null,
        http_status: latestAudit?.httpStatus ?? null,
        ssl_valid: latestAudit?.sslValid ?? null,
        mobile_friendly: latestAudit?.mobileFriendly ?? null,
        load_time_ms: latestAudit?.loadTimeMs ?? null,
        seo_score: latestAudit?.seoScore ?? null,
        audit_findings: (latestAudit?.findings as Record<string, unknown>) ?? {},
        audit_issues: (latestAudit?.issues as Array<Record<string, unknown>>) ?? [],
        detected_technologies: company.technologies.map((t) => ({
          name: t.name,
          category: t.category,
          confidence: t.confidence,
        })),
        public_snippets: publicSnippets,
      }),
    });

    if (!aiRes.ok) {
      throw AppError.serviceUnavailable(`AI Service returned HTTP ${aiRes.status}`);
    }

    const body = (await aiRes.json()) as {
      requirements: Array<{
        category: string;
        title: string;
        observed_facts: string[];
        evidence_summary: string;
        source_url: string;
        potential_service: string;
        confidence_score: number;
        hypothesis_reason: string;
        detected_by_model?: string;
        detected_at?: string;
      }>;
      disclaimer?: string;
    };

    const persisted = [];
    for (const reqItem of body.requirements ?? []) {
      if (!reqItem.observed_facts?.length || !reqItem.source_url) continue;
      const detectedAt = reqItem.detected_at ? new Date(reqItem.detected_at) : new Date();
      const saved = await prisma.detectedRequirement.upsert({
        where: {
          companyId_category: {
            companyId: company.id,
            category: reqItem.category,
          },
        },
        update: {
          title: reqItem.title,
          observedFacts: reqItem.observed_facts,
          evidenceSummary: reqItem.evidence_summary,
          sourceUrl: reqItem.source_url,
          potentialService: reqItem.potential_service,
          confidenceScore: reqItem.confidence_score,
          hypothesisReason: reqItem.hypothesis_reason,
          detectedByModel: reqItem.detected_by_model ?? 'evidence-requirement-engine-v1',
          detectedAt,
        },
        create: {
          companyId: company.id,
          category: reqItem.category,
          title: reqItem.title,
          observedFacts: reqItem.observed_facts,
          evidenceSummary: reqItem.evidence_summary,
          sourceUrl: reqItem.source_url,
          potentialService: reqItem.potential_service,
          confidenceScore: reqItem.confidence_score,
          hypothesisReason: reqItem.hypothesis_reason,
          detectedByModel: reqItem.detected_by_model ?? 'evidence-requirement-engine-v1',
          detectedAt,
        },
      });
      persisted.push(saved);
    }

    const reqTitles = persisted.map((r) => r.title);
    if (reqTitles.length > 0) {
      const merged = Array.from(new Set([...company.developmentOpportunities, ...reqTitles]));
      await prisma.company.update({
        where: { id: company.id },
        data: { developmentOpportunities: merged },
      });
    }

    await activityRepository.create({
      entityType: 'Company',
      entityId: company.id,
      action: 'REQUIREMENTS_DETECTED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: {
        detectedCount: persisted.length,
        categories: persisted.map((r) => r.category),
      },
    });

    return {
      companyId: company.id,
      detectedCount: persisted.length,
      requirements: persisted.map((r) => ({
        ...r,
        detectedAt: r.detectedAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      disclaimer:
        body.disclaimer ??
        'Observed facts are separated from AI-generated hypotheses and do not confirm purchase intent.',
    };
  },

  async listRequirements(query: { companyId?: string; category?: string; limit?: number }) {
    const rows = await prisma.detectedRequirement.findMany({
      where: {
        ...(query.companyId ? { companyId: query.companyId } : {}),
        ...(query.category ? { category: query.category } : {}),
      },
      orderBy: [{ confidenceScore: 'desc' }, { detectedAt: 'desc' }],
      take: query.limit ?? 50,
      include: {
        company: { select: { id: true, name: true, domain: true } },
      },
    });
    return rows.map((r) => ({
      ...r,
      detectedAt: r.detectedAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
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
