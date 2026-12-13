import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { AppError } from '../utils/app-error.js';

interface FastApiRecommendationItem {
  why_potential_client: string;
  potential_problem: string;
  recommended_service: string;
  proposed_technical_solution: string;
  estimated_complexity: string;
  relevant_skills: string[];
  supporting_evidence: string[];
  evidence_urls: string[];
  suggested_first_contact_approach: string;
  model_used?: string;
}

export const recommendationService = {
  async generateForLead(leadId: string, userId?: string) {
    const lead = await prisma.clientLead.findFirst({
      where: { id: leadId, deletedAt: null },
      include: {
        company: {
          include: {
            websiteAudits: { orderBy: { auditedAt: 'desc' }, take: 2 },
            technologies: { orderBy: { confidenceScore: 'desc' }, take: 15 },
            detectedRequirements: { orderBy: { confidenceScore: 'desc' }, take: 10 },
            researchReports: { orderBy: { researchedAt: 'desc' }, take: 1 },
          },
        },
        contacts: { where: { deletedAt: null } },
        leadScores: { orderBy: { scoredAt: 'desc' }, take: 1 },
      },
    });

    if (!lead) {
      throw AppError.notFound('Lead not found.');
    }

    const verifiedContactAvailable = lead.contacts.some(
      (c) => c.verificationStatus === 'VERIFIED'
    );

    const aiRes = await fetch(`${env.AI_SERVICE_URL}/api/v1/agents/recommendations/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_name: lead.company.name,
        domain: lead.company.domain,
        website_url: lead.company.websiteUrl,
        industry: lead.company.industry,
        country: lead.company.country,
        lead_score: lead.leadScores[0]?.overallScore ?? null,
        verified_contact_available: verifiedContactAvailable,
        website_audits: lead.company.websiteAudits,
        technologies: lead.company.technologies,
        detected_requirements: lead.company.detectedRequirements,
        research_reports: lead.company.researchReports,
      }),
    });

    if (!aiRes.ok) {
      throw AppError.serviceUnavailable(`AI Service returned HTTP ${aiRes.status}`);
    }

    const body = (await aiRes.json()) as {
      company_name: string;
      recommendations: FastApiRecommendationItem[];
      disclaimer?: string;
    };

    const items = body.recommendations ?? [];

    await prisma.clientRecommendation.deleteMany({
      where: { leadId: lead.id },
    });

    const created = [];
    for (const item of items) {
      if (!item.supporting_evidence?.length) continue;
      const saved = await prisma.clientRecommendation.create({
        data: {
          companyId: lead.companyId,
          leadId: lead.id,
          whyPotentialClient: item.why_potential_client,
          potentialProblem: item.potential_problem,
          recommendedService: item.recommended_service,
          proposedTechnicalSolution: item.proposed_technical_solution,
          estimatedComplexity: item.estimated_complexity,
          relevantSkills: item.relevant_skills ?? [],
          supportingEvidence: item.supporting_evidence ?? [],
          evidenceUrls: item.evidence_urls ?? [],
          suggestedFirstContactApproach: item.suggested_first_contact_approach,
          modelUsed: item.model_used ?? 'grounded-recommender-v1',
        },
      });
      created.push({
        ...saved,
        generatedAt: saved.generatedAt.toISOString(),
        createdAt: saved.createdAt.toISOString(),
        updatedAt: saved.updatedAt.toISOString(),
      });
    }

    await activityRepository.create({
      entityType: 'ClientLead',
      entityId: lead.id,
      action: 'RECOMMENDATIONS_GENERATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: { count: created.length },
    });

    return {
      leadId: lead.id,
      companyId: lead.companyId,
      generatedCount: created.length,
      recommendations: created,
      disclaimer:
        body.disclaimer ??
        'Recommendations are grounded strictly in observed evidence. No requirements, budgets, or deadlines are invented.',
    };
  },
};
