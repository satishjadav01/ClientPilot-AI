import { AgentStatus, Prisma } from '@prisma/client';
import type {
  AgentConfigDTO,
  AgentOrchestrationStatsDTO,
  SpecializedAgentType,
} from '@clientpilot/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { agentOrchestrationQueue } from '../queues/agent.queue.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { AppError } from '../utils/app-error.js';

const FORBIDDEN_ACTIONS = new Set(['SEND_EMAIL', 'EXTERNAL_COMMITMENT', 'DISPATCH_OUTREACH']);

export const DEFAULT_AGENT_CONFIGS: Record<SpecializedAgentType, AgentConfigDTO> = {
  DISCOVERY_AGENT: {
    agentType: 'DISCOVERY_AGENT',
    displayName: 'Discovery Agent',
    description: 'Analyzes search results and directory records to prioritize target companies.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 1200,
    maxRetries: 3,
    systemPrompt:
      'Analyze collected discovery records and search snippets. Identify uncertainty and never make external commitments.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
  BUSINESS_RESEARCH_AGENT: {
    agentType: 'BUSINESS_RESEARCH_AGENT',
    displayName: 'Business Research Agent',
    description: 'Synthesizes firmographic profile, industry context, and public business signals.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 1200,
    maxRetries: 3,
    systemPrompt:
      'Synthesize verified firmographic facts and public business signals while flagging unverified gaps.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
  WEBSITE_AUDIT_AGENT: {
    agentType: 'WEBSITE_AUDIT_AGENT',
    displayName: 'Website Audit Agent',
    description: 'Interprets Playwright website audit findings, UX/SEO gaps, and accessibility issues.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 1400,
    maxRetries: 3,
    systemPrompt:
      'Summarize measured website audit findings and cite observed URLs without fabricating metrics.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
  CONTACT_FINDER_AGENT: {
    agentType: 'CONTACT_FINDER_AGENT',
    displayName: 'Contact Finder Agent',
    description: 'Evaluates discovered public business emails, phones, and decision-maker coverage.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 1000,
    maxRetries: 3,
    systemPrompt:
      'Assess discovered business contacts and report missing decision-maker channels.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
  CONTACT_VERIFICATION_AGENT: {
    agentType: 'CONTACT_VERIFICATION_AGENT',
    displayName: 'Contact Verification Agent',
    description: 'Reviews email/phone verification statuses, MX/disposable flags, and risk signals.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.1,
    maxTokens: 1000,
    maxRetries: 3,
    systemPrompt:
      'Summarize contact verification statuses and risks without claiming SMTP guarantees deliverability.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
  REQUIREMENT_DETECTION_AGENT: {
    agentType: 'REQUIREMENT_DETECTION_AGENT',
    displayName: 'Requirement Detection Agent',
    description: 'Identifies evidence-backed software/web development requirements and hypotheses.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 1400,
    maxRetries: 3,
    systemPrompt:
      'Separate observed facts from AI hypotheses and never claim purchase intent without supporting evidence.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
  LEAD_QUALIFICATION_AGENT: {
    agentType: 'LEAD_QUALIFICATION_AGENT',
    displayName: 'Lead Qualification Agent',
    description: 'Scores ICP fit, contactability, and technical opportunity signals for qualification.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 1200,
    maxRetries: 3,
    systemPrompt:
      'Evaluate lead qualification readiness strictly from collected scores, contacts, and audit evidence.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
  REPORTING_AGENT: {
    agentType: 'REPORTING_AGENT',
    displayName: 'Reporting Agent',
    description: 'Generates executive summaries of company intelligence, audits, and next steps.',
    enabled: true,
    model: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 1600,
    maxRetries: 3,
    systemPrompt:
      'Compile executive intelligence briefs for human review; never send emails or make external commitments.',
    forbiddenActions: Array.from(FORBIDDEN_ACTIONS),
  },
};

export const agentOrchestratorService = {
  async listConfigs(): Promise<AgentConfigDTO[]> {
    const dbConfigs = await prisma.agentConfig.findMany();
    const byType = new Map(dbConfigs.map((c) => [c.agentType, c]));

    return (Object.keys(DEFAULT_AGENT_CONFIGS) as SpecializedAgentType[]).map((agentType) => {
      const def = DEFAULT_AGENT_CONFIGS[agentType];
      const stored = byType.get(agentType);
      if (!stored) return def;
      return {
        id: stored.id,
        agentType,
        displayName: stored.displayName,
        description: stored.description,
        enabled: stored.enabled,
        model: stored.model,
        temperature: stored.temperature,
        maxTokens: stored.maxTokens,
        maxRetries: stored.maxRetries,
        systemPrompt: stored.systemPrompt,
        forbiddenActions: def.forbiddenActions,
        updatedAt: stored.updatedAt.toISOString(),
      };
    });
  },

  async getConfig(agentType: SpecializedAgentType): Promise<AgentConfigDTO> {
    const def = DEFAULT_AGENT_CONFIGS[agentType];
    if (!def) throw AppError.notFound(`Unknown agent type: ${agentType}`);

    const stored = await prisma.agentConfig.findUnique({ where: { agentType } });
    if (!stored) return def;

    return {
      id: stored.id,
      agentType,
      displayName: stored.displayName,
      description: stored.description,
      enabled: stored.enabled,
      model: stored.model,
      temperature: stored.temperature,
      maxTokens: stored.maxTokens,
      maxRetries: stored.maxRetries,
      systemPrompt: stored.systemPrompt,
      forbiddenActions: def.forbiddenActions,
      updatedAt: stored.updatedAt.toISOString(),
    };
  },

  async updateConfig(
    agentType: SpecializedAgentType,
    data: {
      enabled?: boolean;
      model?: string;
      temperature?: number;
      maxTokens?: number;
      maxRetries?: number;
      systemPrompt?: string;
    },
    userId?: string
  ): Promise<AgentConfigDTO> {
    const def = DEFAULT_AGENT_CONFIGS[agentType];
    if (!def) throw AppError.notFound(`Unknown agent type: ${agentType}`);

    const saved = await prisma.agentConfig.upsert({
      where: { agentType },
      update: {
        ...(data.enabled !== undefined ? { enabled: data.enabled } : {}),
        ...(data.model !== undefined ? { model: data.model } : {}),
        ...(data.temperature !== undefined ? { temperature: data.temperature } : {}),
        ...(data.maxTokens !== undefined ? { maxTokens: data.maxTokens } : {}),
        ...(data.maxRetries !== undefined ? { maxRetries: data.maxRetries } : {}),
        ...(data.systemPrompt !== undefined ? { systemPrompt: data.systemPrompt } : {}),
      },
      create: {
        agentType,
        displayName: def.displayName,
        description: def.description,
        enabled: data.enabled ?? def.enabled,
        model: data.model ?? def.model,
        temperature: data.temperature ?? def.temperature,
        maxTokens: data.maxTokens ?? def.maxTokens,
        maxRetries: data.maxRetries ?? def.maxRetries,
        systemPrompt: data.systemPrompt ?? def.systemPrompt,
      },
    });

    await activityRepository.create({
      entityType: 'AgentConfig',
      entityId: saved.id,
      action: 'UPDATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      metadata: { agentType, enabled: saved.enabled, model: saved.model },
    });

    return {
      id: saved.id,
      agentType,
      displayName: saved.displayName,
      description: saved.description,
      enabled: saved.enabled,
      model: saved.model,
      temperature: saved.temperature,
      maxTokens: saved.maxTokens,
      maxRetries: saved.maxRetries,
      systemPrompt: saved.systemPrompt,
      forbiddenActions: def.forbiddenActions,
      updatedAt: saved.updatedAt.toISOString(),
    };
  },

  async gatherCollectedData(params: {
    companyId?: string;
    leadId?: string;
    extraInput?: Record<string, unknown>;
  }): Promise<Record<string, unknown>> {
    const collected: Record<string, unknown> = { ...(params.extraInput ?? {}) };

    if (params.companyId) {
      const company = await prisma.company.findFirst({
        where: { id: params.companyId, deletedAt: null },
        include: {
          contacts: {
            where: { deletedAt: null },
            take: 15,
            select: {
              id: true,
              displayName: true,
              jobTitle: true,
              businessEmail: true,
              workPhone: true,
              verificationStatus: true,
              verificationSource: true,
            },
          },
          websiteAudits: {
            orderBy: { auditedAt: 'desc' },
            take: 2,
            select: {
              id: true,
              url: true,
              status: true,
              httpStatus: true,
              sslValid: true,
              mobileFriendly: true,
              loadTimeMs: true,
              seoScore: true,
              issues: true,
              opportunities: true,
              auditedAt: true,
            },
          },
          technologies: {
            take: 20,
            select: {
              name: true,
              category: true,
              source: true,
              confidence: true,
              indicatorOnly: true,
            },
          },
          detectedRequirements: {
            take: 15,
            select: {
              category: true,
              title: true,
              observedFacts: true,
              sourceUrl: true,
              confidenceScore: true,
            },
          },
        },
      });
      if (!company) {
        throw AppError.notFound('Target company not found.');
      }
      collected.company = {
        id: company.id,
        name: company.name,
        domain: company.domain,
        websiteUrl: company.websiteUrl,
        industry: company.industry,
        country: company.country,
        description: company.description,
      };
      collected.contacts = company.contacts;
      collected.websiteAudits = company.websiteAudits;
      collected.technologies = company.technologies;
      collected.detectedRequirements = company.detectedRequirements;
    }

    if (params.leadId) {
      const lead = await prisma.clientLead.findFirst({
        where: { id: params.leadId, deletedAt: null },
        include: {
          leadScores: { orderBy: { scoredAt: 'desc' }, take: 2 },
        },
      });
      if (lead) {
        collected.lead = lead;
      }
    }

    return collected;
  },

  async dispatchAgent(
    params: {
      agentType: SpecializedAgentType;
      companyId?: string;
      leadId?: string;
      discoveryJobId?: string;
      mode?: 'sync' | 'queue';
      requestedAction?: string;
      input?: Record<string, unknown>;
    },
    userId?: string
  ) {
    if (params.requestedAction && FORBIDDEN_ACTIONS.has(params.requestedAction.toUpperCase())) {
      throw new AppError(
        `Action '${params.requestedAction}' is forbidden: agents cannot independently send emails or make external commitments.`,
        403,
        'AGENT_GUARDRAIL_BLOCKED'
      );
    }

    const config = await this.getConfig(params.agentType);
    if (!config.enabled) {
      throw AppError.badRequest(`Agent '${config.displayName}' is currently disabled.`);
    }

    const collectedData = await this.gatherCollectedData({
      companyId: params.companyId,
      leadId: params.leadId,
      extraInput: params.input,
    });

    const execution = await prisma.agentExecution.create({
      data: {
        discoveryJobId: params.discoveryJobId,
        agentType: params.agentType,
        companyId: params.companyId,
        leadId: params.leadId,
        agentName: config.displayName,
        taskType: params.agentType,
        status: params.mode === 'queue' ? AgentStatus.PENDING : AgentStatus.RUNNING,
        inputSummary: {
          companyId: params.companyId ?? null,
          leadId: params.leadId ?? null,
          mode: params.mode ?? 'sync',
        } as Prisma.InputJsonValue,
      },
    });

    if (params.mode === 'queue') {
      const job = await agentOrchestrationQueue.add(
        params.agentType,
        {
          executionId: execution.id,
          agentType: params.agentType,
          companyId: params.companyId,
          leadId: params.leadId,
          discoveryJobId: params.discoveryJobId,
          collectedData,
        },
        { attempts: config.maxRetries }
      );

      const updated = await prisma.agentExecution.update({
        where: { id: execution.id },
        data: { queueJobId: job.id ? String(job.id) : null },
      });

      return {
        ...updated,
        startedAt: updated.startedAt.toISOString(),
        completedAt: updated.completedAt?.toISOString() ?? null,
      };
    }

    return this.runExecution({
      executionId: execution.id,
      agentType: params.agentType,
      collectedData,
      config,
      userId,
    });
  },

  async runExecution(params: {
    executionId: string;
    agentType: SpecializedAgentType;
    collectedData: Record<string, unknown>;
    config?: AgentConfigDTO;
    userId?: string;
  }) {
    const config = params.config ?? (await this.getConfig(params.agentType));
    const startedMs = Date.now();

    try {
      const aiRes = await fetch(`${env.AI_SERVICE_URL}/api/v1/agents/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_type: params.agentType,
          collected_data: params.collectedData,
          model: config.model,
          temperature: config.temperature,
          max_tokens: config.maxTokens,
          max_retries: config.maxRetries,
        }),
      });

      if (!aiRes.ok) {
        throw new Error(`FastAPI AI Service returned HTTP ${aiRes.status}`);
      }

      const body = (await aiRes.json()) as {
        status: 'SUCCEEDED' | 'FAILED' | 'BLOCKED';
        output: Record<string, unknown>;
        model_used: string;
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
        estimated_cost_usd: number;
        attempts: number;
        error_message?: string | null;
      };

      const isSuccess = body.status === 'SUCCEEDED';
      const updated = await prisma.agentExecution.update({
        where: { id: params.executionId },
        data: {
          status: isSuccess ? AgentStatus.SUCCEEDED : AgentStatus.FAILED,
          attempts: body.attempts ?? 1,
          promptTokens: body.prompt_tokens ?? 0,
          completionTokens: body.completion_tokens ?? 0,
          totalTokens: body.total_tokens ?? 0,
          estimatedCostUsd: body.estimated_cost_usd ?? 0,
          modelUsed: body.model_used || config.model,
          durationMs: Date.now() - startedMs,
          completedAt: new Date(),
          outputSummary: body.output as Prisma.InputJsonValue,
          errorMessage: body.error_message ?? null,
        },
      });

      await activityRepository.create({
        entityType: 'AgentExecution',
        entityId: updated.id,
        action: isSuccess ? 'AGENT_SUCCEEDED' : 'AGENT_FAILED',
        ...(params.userId ? { user: { connect: { id: params.userId } } } : {}),
        metadata: {
          agentType: params.agentType,
          totalTokens: updated.totalTokens,
          estimatedCostUsd: updated.estimatedCostUsd,
        },
      });

      return {
        ...updated,
        startedAt: updated.startedAt.toISOString(),
        completedAt: updated.completedAt?.toISOString() ?? null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Agent execution failed';
      const failed = await prisma.agentExecution.update({
        where: { id: params.executionId },
        data: {
          status: AgentStatus.FAILED,
          durationMs: Date.now() - startedMs,
          completedAt: new Date(),
          errorMessage: message,
        },
      });

      return {
        ...failed,
        startedAt: failed.startedAt.toISOString(),
        completedAt: failed.completedAt?.toISOString() ?? null,
      };
    }
  },

  async listExecutions(query: {
    agentType?: string;
    status?: AgentStatus;
    companyId?: string;
    limit?: number;
  }) {
    const rows = await prisma.agentExecution.findMany({
      where: {
        ...(query.agentType ? { agentType: query.agentType } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.companyId ? { companyId: query.companyId } : {}),
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: query.limit ?? 30,
    });

    return rows.map((r) => ({
      ...r,
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
    }));
  },

  async getStats(): Promise<AgentOrchestrationStatsDTO> {
    const [
      totalExecutions,
      succeededExecutions,
      failedExecutions,
      runningExecutions,
      tokenAgg,
      configs,
    ] = await Promise.all([
      prisma.agentExecution.count(),
      prisma.agentExecution.count({ where: { status: AgentStatus.SUCCEEDED } }),
      prisma.agentExecution.count({ where: { status: AgentStatus.FAILED } }),
      prisma.agentExecution.count({
        where: { status: { in: [AgentStatus.PENDING, AgentStatus.RUNNING] } },
      }),
      prisma.agentExecution.aggregate({
        _sum: { totalTokens: true, estimatedCostUsd: true },
      }),
      this.listConfigs(),
    ]);

    return {
      totalExecutions,
      succeededExecutions,
      failedExecutions,
      runningExecutions,
      totalTokens: tokenAgg._sum.totalTokens ?? 0,
      totalEstimatedCostUsd: Number((tokenAgg._sum.estimatedCostUsd ?? 0).toFixed(6)),
      enabledAgents: configs.filter((c) => c.enabled).length,
      totalAgents: configs.length,
    };
  },

  async researchCompany(companyId: string, userId?: string) {
    const company = await prisma.company.findFirst({
      where: { id: companyId, deletedAt: null },
      include: {
        websiteAudits: { orderBy: { auditedAt: 'desc' }, take: 3 },
        technologies: { orderBy: { confidenceScore: 'desc' }, take: 25 },
        detectedRequirements: { orderBy: { confidenceScore: 'desc' }, take: 15 },
      },
    });
    if (!company) {
      throw AppError.notFound('Company not found.');
    }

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

    const startedMs = Date.now();
    const aiRes = await fetch(`${env.AI_SERVICE_URL}/api/v1/agents/company-research`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_name: company.name,
        domain: company.domain,
        website_url: company.websiteUrl,
        industry: company.industry,
        country: company.country,
        description: company.description,
        technologies: company.technologies,
        website_audits: company.websiteAudits,
        detected_requirements: company.detectedRequirements,
        public_snippets: searchResults.map((r) => ({
          title: r.title,
          snippet: r.snippet ?? '',
          source_url: r.sourceUrl,
        })),
      }),
    });

    if (!aiRes.ok) {
      throw AppError.serviceUnavailable(`AI Service returned HTTP ${aiRes.status}`);
    }

    const body = (await aiRes.json()) as {
      company_summary: string;
      business_model: string;
      industry: string;
      products_and_services: string[];
      target_customers: string[];
      technology_signals: string[];
      advertised_projects: string[];
      hiring_signals: string[];
      business_opportunities: string[];
      software_requirements: string[];
      relevant_services: string[];
      skill_alignment: Array<{
        requirement: string;
        matched_skills: string[];
        service_offered: string;
        fit_level: string;
      }>;
      skill_match_score: number;
      evidence_urls: string[];
      research_confidence: number;
      uncertainty_notes: string[];
      model_used: string;
      total_tokens: number;
      estimated_cost_usd: number;
    };

    const normalizedAlignment = (body.skill_alignment ?? []).map((a) => ({
      requirement: a.requirement,
      matchedSkills: a.matched_skills,
      serviceOffered: a.service_offered,
      fitLevel: a.fit_level,
    }));

    const saved = await prisma.companyResearch.create({
      data: {
        companyId: company.id,
        companySummary: body.company_summary,
        businessModel: body.business_model,
        industry: body.industry,
        productsAndServices: body.products_and_services ?? [],
        targetCustomers: body.target_customers ?? [],
        technologySignals: body.technology_signals ?? [],
        advertisedProjects: body.advertised_projects ?? [],
        hiringSignals: body.hiring_signals ?? [],
        businessOpportunities: body.business_opportunities ?? [],
        softwareRequirements: body.software_requirements ?? [],
        relevantServices: body.relevant_services ?? [],
        skillAlignment: normalizedAlignment as Prisma.InputJsonValue,
        skillMatchScore: body.skill_match_score ?? 0,
        evidenceUrls: body.evidence_urls ?? [],
        researchConfidence: body.research_confidence ?? 50,
        uncertaintyNotes: body.uncertainty_notes ?? [],
        modelUsed: body.model_used,
        totalTokens: body.total_tokens ?? 0,
        estimatedCostUsd: body.estimated_cost_usd ?? 0,
      },
    });

    await prisma.agentExecution.create({
      data: {
        agentType: 'BUSINESS_RESEARCH_AGENT',
        companyId: company.id,
        agentName: 'Business Research Agent',
        taskType: 'COMPANY_RESEARCH',
        status: AgentStatus.SUCCEEDED,
        totalTokens: body.total_tokens ?? 0,
        estimatedCostUsd: body.estimated_cost_usd ?? 0,
        modelUsed: body.model_used,
        durationMs: Date.now() - startedMs,
        completedAt: new Date(),
        outputSummary: { researchId: saved.id, skillMatchScore: saved.skillMatchScore },
      },
    });

    await activityRepository.create({
      entityType: 'CompanyResearch',
      entityId: saved.id,
      action: 'RESEARCHED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return {
      ...saved,
      researchedAt: saved.researchedAt.toISOString(),
      createdAt: saved.createdAt.toISOString(),
      updatedAt: saved.updatedAt.toISOString(),
    };
  },
};
