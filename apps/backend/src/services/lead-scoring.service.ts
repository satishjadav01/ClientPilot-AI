import type { Prisma } from '@prisma/client';
import type {
  LeadPriorityCategory,
  LeadScoreFactorBreakdown,
  LeadScoringWeightsDTO,
} from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { AppError } from '../utils/app-error.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

export const DEFAULT_LEAD_SCORING_WEIGHTS: LeadScoringWeightsDTO = {
  relevantDevelopmentRequirement: 25,
  activeProjectOrHiring: 20,
  businessAndServiceFit: 20,
  validOfficialWebsite: 10,
  verifiedBusinessEmail: 10,
  availableBusinessPhone: 5,
  recentOpportunitySignal: 10,
};

export const LEAD_QUALITY_DISCLAIMER =
  'Score reflects lead quality and technical service fit from observed public data; it does NOT represent confirmed purchase intent.';

export function classifyLeadPriority(score: number): {
  category: LeadPriorityCategory;
  label: string;
} {
  if (score >= 80) return { category: 'HIGH_PRIORITY', label: 'High priority' };
  if (score >= 60) return { category: 'MEDIUM_PRIORITY', label: 'Medium priority' };
  if (score >= 40) return { category: 'LOW_PRIORITY', label: 'Low priority' };
  return { category: 'RESEARCH_REQUIRED', label: 'Research required' };
}

export interface ScoreComputationInput {
  hasDetectedRequirement: boolean;
  requirementCount: number;
  hasActiveProjectOrHiring: boolean;
  skillMatchScore: number;
  hasValidOfficialWebsite: boolean;
  hasVerifiedBusinessEmail: boolean;
  hasAvailableBusinessPhone: boolean;
  hasRecentOpportunitySignal: boolean;
  weights: LeadScoringWeightsDTO;
}

export function computeTransparentLeadScore(input: ScoreComputationInput) {
  const { weights } = input;
  const breakdown: LeadScoreFactorBreakdown[] = [];

  // 1. Relevant development requirement (25)
  const reqEarned = input.hasDetectedRequirement ? weights.relevantDevelopmentRequirement : 0;
  breakdown.push({
    key: 'relevantDevelopmentRequirement',
    label: 'Relevant development requirement',
    maxPoints: weights.relevantDevelopmentRequirement,
    earnedPoints: reqEarned,
    satisfied: input.hasDetectedRequirement,
    explanation: input.hasDetectedRequirement
      ? `${input.requirementCount} evidence-backed development requirement(s) detected.`
      : 'No development requirements detected yet (0 points awarded for missing data).',
  });

  // 2. Evidence of active project or hiring (20)
  const hiringEarned = input.hasActiveProjectOrHiring ? weights.activeProjectOrHiring : 0;
  breakdown.push({
    key: 'activeProjectOrHiring',
    label: 'Evidence of active project or hiring',
    maxPoints: weights.activeProjectOrHiring,
    earnedPoints: hiringEarned,
    satisfied: input.hasActiveProjectOrHiring,
    explanation: input.hasActiveProjectOrHiring
      ? 'Public hiring or active project signals observed.'
      : 'No active project or hiring signals observed (0 points awarded).',
  });

  // 3. Business and service fit (20)
  const fitRatio = Math.max(0, Math.min(100, input.skillMatchScore)) / 100;
  const fitEarned = input.skillMatchScore > 0 ? Math.round(weights.businessAndServiceFit * fitRatio) : 0;
  breakdown.push({
    key: 'businessAndServiceFit',
    label: 'Business and service fit',
    maxPoints: weights.businessAndServiceFit,
    earnedPoints: fitEarned,
    satisfied: fitEarned > 0,
    explanation:
      fitEarned > 0
        ? `Skill and service alignment measured at ${input.skillMatchScore}% against your stack.`
        : 'No verified service/skill alignment measured yet (0 points awarded).',
  });

  // 4. Valid official website and company identity (10)
  const webEarned = input.hasValidOfficialWebsite ? weights.validOfficialWebsite : 0;
  breakdown.push({
    key: 'validOfficialWebsite',
    label: 'Valid official website and company identity',
    maxPoints: weights.validOfficialWebsite,
    earnedPoints: webEarned,
    satisfied: input.hasValidOfficialWebsite,
    explanation: input.hasValidOfficialWebsite
      ? 'Official website verified reachable with valid company domain.'
      : 'Official website not yet audited as reachable/valid (0 points awarded).',
  });

  // 5. Available verified business email (10)
  const emailEarned = input.hasVerifiedBusinessEmail ? weights.verifiedBusinessEmail : 0;
  breakdown.push({
    key: 'verifiedBusinessEmail',
    label: 'Available verified business email',
    maxPoints: weights.verifiedBusinessEmail,
    earnedPoints: emailEarned,
    satisfied: input.hasVerifiedBusinessEmail,
    explanation: input.hasVerifiedBusinessEmail
      ? 'At least one business email is marked VERIFIED.'
      : 'No verified business email available (0 points awarded).',
  });

  // 6. Available business phone (5)
  const phoneEarned = input.hasAvailableBusinessPhone ? weights.availableBusinessPhone : 0;
  breakdown.push({
    key: 'availableBusinessPhone',
    label: 'Available business phone',
    maxPoints: weights.availableBusinessPhone,
    earnedPoints: phoneEarned,
    satisfied: input.hasAvailableBusinessPhone,
    explanation: input.hasAvailableBusinessPhone
      ? 'Public business phone number is available.'
      : 'No business phone number discovered (0 points awarded).',
  });

  // 7. Recent opportunity signal (10)
  const recentEarned = input.hasRecentOpportunitySignal ? weights.recentOpportunitySignal : 0;
  breakdown.push({
    key: 'recentOpportunitySignal',
    label: 'Recent opportunity signal',
    maxPoints: weights.recentOpportunitySignal,
    earnedPoints: recentEarned,
    satisfied: input.hasRecentOpportunitySignal,
    explanation: input.hasRecentOpportunitySignal
      ? 'Opportunity or audit signal observed within the last 30 days.'
      : 'No recent (<30 days) opportunity signal recorded (0 points awarded).',
  });

  const overallScore = Math.max(
    0,
    Math.min(
      100,
      breakdown.reduce((sum, item) => sum + item.earnedPoints, 0)
    )
  );

  const { category, label } = classifyLeadPriority(overallScore);
  const satisfiedFactors = breakdown.filter((b) => b.satisfied).map((b) => b.label);
  const rationale =
    satisfiedFactors.length > 0
      ? `Scored ${overallScore}/100 (${label}) based on: ${satisfiedFactors.join(', ')}. ${LEAD_QUALITY_DISCLAIMER}`
      : `Scored 0/100 (${label}): no verified supporting signals yet. ${LEAD_QUALITY_DISCLAIMER}`;

  const icpFitScore = Math.round(((fitEarned + webEarned) / Math.max(1, weights.businessAndServiceFit + weights.validOfficialWebsite)) * 100);
  const intentScore = Math.round(((reqEarned + hiringEarned + recentEarned) / Math.max(1, weights.relevantDevelopmentRequirement + weights.activeProjectOrHiring + weights.recentOpportunitySignal)) * 100);
  const contactabilityScore = Math.round(((emailEarned + phoneEarned) / Math.max(1, weights.verifiedBusinessEmail + weights.availableBusinessPhone)) * 100);

  return {
    overallScore,
    priorityCategory: category,
    priorityLabel: label,
    breakdown,
    weightsUsed: weights,
    rationale,
    qualityDisclaimer: LEAD_QUALITY_DISCLAIMER,
    icpFitScore,
    intentScore,
    contactabilityScore,
  };
}

export const leadScoringService = {
  async getWeights(): Promise<LeadScoringWeightsDTO> {
    const cfg = await prisma.leadScoreConfig.findUnique({ where: { key: 'default' } });
    if (!cfg) return { ...DEFAULT_LEAD_SCORING_WEIGHTS };
    return {
      relevantDevelopmentRequirement: cfg.relevantDevelopmentRequirement,
      activeProjectOrHiring: cfg.activeProjectOrHiring,
      businessAndServiceFit: cfg.businessAndServiceFit,
      validOfficialWebsite: cfg.validOfficialWebsite,
      verifiedBusinessEmail: cfg.verifiedBusinessEmail,
      availableBusinessPhone: cfg.availableBusinessPhone,
      recentOpportunitySignal: cfg.recentOpportunitySignal,
    };
  },

  async updateWeights(weights: LeadScoringWeightsDTO, userId?: string): Promise<LeadScoringWeightsDTO> {
    const saved = await prisma.leadScoreConfig.upsert({
      where: { key: 'default' },
      update: weights,
      create: { key: 'default', ...weights },
    });

    await activityRepository.create({
      entityType: 'LeadScoreConfig',
      entityId: saved.id,
      action: 'UPDATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: weights as unknown as Prisma.InputJsonValue,
    });

    return {
      relevantDevelopmentRequirement: saved.relevantDevelopmentRequirement,
      activeProjectOrHiring: saved.activeProjectOrHiring,
      businessAndServiceFit: saved.businessAndServiceFit,
      validOfficialWebsite: saved.validOfficialWebsite,
      verifiedBusinessEmail: saved.verifiedBusinessEmail,
      availableBusinessPhone: saved.availableBusinessPhone,
      recentOpportunitySignal: saved.recentOpportunitySignal,
    };
  },

  async scoreLead(leadId: string, userId?: string) {
    const lead = await prisma.clientLead.findFirst({
      where: { id: leadId, deletedAt: null },
      include: {
        company: {
          include: {
            websiteAudits: { orderBy: { auditedAt: 'desc' }, take: 2 },
            detectedRequirements: { orderBy: { detectedAt: 'desc' }, take: 10 },
            researchReports: { orderBy: { researchedAt: 'desc' }, take: 1 },
          },
        },
        contacts: { where: { deletedAt: null } },
      },
    });

    if (!lead) throw AppError.notFound('Lead not found.');

    const weights = await this.getWeights();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const reqCount = lead.company.detectedRequirements.length;
    const hasDetectedRequirement =
      reqCount > 0 || lead.company.developmentOpportunities.length > 0;

    const latestResearch = lead.company.researchReports[0];
    const hasActiveProjectOrHiring = Boolean(
      latestResearch &&
        (latestResearch.hiringSignals.length > 0 || latestResearch.advertisedProjects.length > 0)
    );

    const skillMatchScore = latestResearch?.skillMatchScore ?? (hasDetectedRequirement ? 60 : 0);

    const latestAudit = lead.company.websiteAudits[0];
    const hasValidOfficialWebsite = Boolean(
      lead.company.domain &&
        latestAudit &&
        latestAudit.status === 'COMPLETED' &&
        (latestAudit.httpStatus === null || latestAudit.httpStatus < 400)
    );

    const hasVerifiedBusinessEmail = lead.contacts.some(
      (c) => Boolean(c.businessEmail) && c.verificationStatus === 'VERIFIED'
    );
    const hasAvailableBusinessPhone =
      Boolean(lead.company.publicPhone) ||
      lead.contacts.some((c) => Boolean(c.workPhone || c.phoneFormatted));

    const hasRecentOpportunitySignal =
      lead.company.detectedRequirements.some((r) => r.detectedAt >= thirtyDaysAgo) ||
      Boolean(latestAudit && latestAudit.auditedAt >= thirtyDaysAgo) ||
      Boolean(latestResearch && latestResearch.researchedAt >= thirtyDaysAgo);

    const computed = computeTransparentLeadScore({
      hasDetectedRequirement,
      requirementCount: Math.max(reqCount, lead.company.developmentOpportunities.length),
      hasActiveProjectOrHiring,
      skillMatchScore,
      hasValidOfficialWebsite,
      hasVerifiedBusinessEmail,
      hasAvailableBusinessPhone,
      hasRecentOpportunitySignal,
      weights,
    });

    const existing = await prisma.leadScore.findFirst({
      where: { leadId: lead.id, requirementId: null },
    });

    const now = new Date();
    const saved = existing
      ? await prisma.leadScore.update({
          where: { id: existing.id },
          data: {
            overallScore: computed.overallScore,
            icpFitScore: computed.icpFitScore,
            intentScore: computed.intentScore,
            contactabilityScore: computed.contactabilityScore,
            priorityCategory: computed.priorityCategory,
            breakdown: computed.breakdown as unknown as Prisma.InputJsonValue,
            weightsUsed: computed.weightsUsed as unknown as Prisma.InputJsonValue,
            qualityDisclaimer: computed.qualityDisclaimer,
            rationale: computed.rationale,
            scoredByModel: 'transparent-lead-scorer-v2',
            scoredAt: now,
          },
        })
      : await prisma.leadScore.create({
          data: {
            leadId: lead.id,
            companyId: lead.companyId,
            overallScore: computed.overallScore,
            icpFitScore: computed.icpFitScore,
            intentScore: computed.intentScore,
            contactabilityScore: computed.contactabilityScore,
            priorityCategory: computed.priorityCategory,
            breakdown: computed.breakdown as unknown as Prisma.InputJsonValue,
            weightsUsed: computed.weightsUsed as unknown as Prisma.InputJsonValue,
            qualityDisclaimer: computed.qualityDisclaimer,
            rationale: computed.rationale,
            scoredByModel: 'transparent-lead-scorer-v2',
            scoredAt: now,
          },
        });

    await prisma.leadScoreHistory.create({
      data: {
        leadId: lead.id,
        overallScore: computed.overallScore,
        priorityCategory: computed.priorityCategory,
        breakdown: computed.breakdown as unknown as Prisma.InputJsonValue,
        weightsUsed: computed.weightsUsed as unknown as Prisma.InputJsonValue,
        rationale: computed.rationale,
        scoredAt: now,
      },
    });

    await activityRepository.create({
      entityType: 'LeadScore',
      entityId: saved.id,
      action: 'SCORED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: {
        leadId: lead.id,
        overallScore: computed.overallScore,
        priorityCategory: computed.priorityCategory,
      },
    });

    return {
      ...saved,
      priorityLabel: computed.priorityLabel,
      breakdown: computed.breakdown,
      weightsUsed: computed.weightsUsed,
      qualityDisclaimer: computed.qualityDisclaimer,
      scoredAt: saved.scoredAt.toISOString(),
    };
  },

  async recalculateAll(params: { leadIds?: string[]; limit?: number }, userId?: string) {
    const leads = await prisma.clientLead.findMany({
      where: {
        deletedAt: null,
        ...(params.leadIds ? { id: { in: params.leadIds } } : {}),
      },
      select: { id: true },
      take: params.leadIds ? params.leadIds.length : (params.limit ?? 50),
      orderBy: [{ createdAt: 'desc' }],
    });

    const results = [];
    for (const l of leads) {
      results.push(await this.scoreLead(l.id, userId));
    }
    return {
      recalculatedCount: results.length,
      items: results,
    };
  },

  async listScores(query: {
    page?: number;
    limit?: number;
    search?: string;
    minScore?: number;
    maxScore?: number;
    priorityCategory?: LeadPriorityCategory;
  }) {
    const { page, limit, skip, search } = normalizePagination(query, ['overallScore', 'scoredAt']);
    const where: Prisma.LeadScoreWhereInput = {
      lead: { deletedAt: null },
      ...(query.priorityCategory ? { priorityCategory: query.priorityCategory } : {}),
      ...(query.minScore !== undefined || query.maxScore !== undefined
        ? {
            overallScore: {
              ...(query.minScore !== undefined ? { gte: query.minScore } : {}),
              ...(query.maxScore !== undefined ? { lte: query.maxScore } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            company: {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { domain: { contains: search, mode: 'insensitive' } },
                { industry: { contains: search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.leadScore.count({ where }),
      prisma.leadScore.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ overallScore: 'desc' }, { scoredAt: 'desc' }],
        include: {
          company: { select: { id: true, name: true, domain: true, industry: true, country: true } },
        },
      }),
    ]);

    return {
      items: rows.map((r) => {
        const { label } = classifyLeadPriority(r.overallScore);
        return {
          id: r.id,
          leadId: r.leadId,
          companyId: r.companyId,
          companyName: r.company.name,
          domain: r.company.domain,
          industry: r.company.industry,
          country: r.company.country,
          overallScore: r.overallScore,
          priorityCategory: r.priorityCategory as LeadPriorityCategory,
          priorityLabel: label,
          breakdown: (r.breakdown ?? []) as unknown as LeadScoreFactorBreakdown[],
          weightsUsed: (r.weightsUsed ?? DEFAULT_LEAD_SCORING_WEIGHTS) as unknown as LeadScoringWeightsDTO,
          rationale: r.rationale ?? '',
          qualityDisclaimer: r.qualityDisclaimer ?? LEAD_QUALITY_DISCLAIMER,
          scoredAt: r.scoredAt.toISOString(),
        };
      }),
      meta: buildPaginationMeta(total, page, limit),
    };
  },

  async getHistory(leadId: string) {
    const rows = await prisma.leadScoreHistory.findMany({
      where: { leadId },
      orderBy: { scoredAt: 'desc' },
      take: 25,
    });
    return rows.map((r) => ({
      ...r,
      scoredAt: r.scoredAt.toISOString(),
    }));
  },
};
