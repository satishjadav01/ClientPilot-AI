import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';
import {
  classifyLeadPriority,
  computeTransparentLeadScore,
  DEFAULT_LEAD_SCORING_WEIGHTS,
} from '../src/services/lead-scoring.service.js';

let mockWeights: Record<string, unknown> | null = null;
const mockScores: Array<Record<string, unknown>> = [];
const mockHistory: Array<Record<string, unknown>> = [];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      leadScoreConfig: {
        findUnique: vi.fn(async () => mockWeights),
        upsert: vi.fn(async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
          mockWeights = mockWeights ? { ...mockWeights, ...update } : { id: 'cfg_1', ...create };
          return mockWeights;
        }),
      },
      clientLead: {
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'lead_1'
            ? {
                id: 'lead_1',
                companyId: 'cmp_1',
                company: {
                  id: 'cmp_1',
                  name: 'Acme Studio',
                  domain: 'acmestudio.io',
                  industry: 'Technology',
                  country: 'United States',
                  publicPhone: '+14155552671',
                  developmentOpportunities: ['Website Redesign'],
                  websiteAudits: [
                    {
                      id: 'aud_1',
                      status: 'COMPLETED',
                      httpStatus: 200,
                      auditedAt: new Date(),
                    },
                  ],
                  detectedRequirements: [
                    { id: 'req_1', title: 'Website Redesign', detectedAt: new Date() },
                  ],
                  researchReports: [
                    {
                      id: 'res_1',
                      hiringSignals: ['Hiring React developer'],
                      advertisedProjects: [],
                      skillMatchScore: 100,
                      researchedAt: new Date(),
                    },
                  ],
                },
                contacts: [
                  {
                    id: 'cnt_1',
                    businessEmail: 'alice@acmestudio.io',
                    workPhone: '+14155552671',
                    verificationStatus: 'VERIFIED',
                  },
                ],
              }
            : null
        ),
        findMany: vi.fn(async () => [{ id: 'lead_1' }]),
      },
      leadScore: {
        findFirst: vi.fn(async ({ where }: { where: { leadId: string } }) =>
          mockScores.find((s) => s.leadId === where.leadId) ?? null
        ),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `score_${mockScores.length + 1}`,
            company: {
              id: 'cmp_1',
              name: 'Acme Studio',
              domain: 'acmestudio.io',
              industry: 'Technology',
              country: 'United States',
            },
            ...data,
          };
          mockScores.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = mockScores.findIndex((s) => s.id === where.id);
          mockScores[idx] = { ...mockScores[idx], ...data };
          return mockScores[idx];
        }),
        count: vi.fn(async () => mockScores.length),
        findMany: vi.fn(async () => mockScores),
      },
      leadScoreHistory: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `hist_${mockHistory.length + 1}`, ...data };
          mockHistory.push(row);
          return row;
        }),
        findMany: vi.fn(async ({ where }: { where: { leadId: string } }) =>
          mockHistory.filter((h) => h.leadId === where.leadId)
        ),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Intelligent Lead Scoring Engine', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockWeights = null;
    mockScores.length = 0;
    mockHistory.length = 0;
  });

  it('computes transparent scores, never rewards missing data, and classifies all 4 priority tiers', () => {
    expect(classifyLeadPriority(85).category).toBe('HIGH_PRIORITY');
    expect(classifyLeadPriority(65).category).toBe('MEDIUM_PRIORITY');
    expect(classifyLeadPriority(45).category).toBe('LOW_PRIORITY');
    expect(classifyLeadPriority(20).category).toBe('RESEARCH_REQUIRED');

    const empty = computeTransparentLeadScore({
      hasDetectedRequirement: false,
      requirementCount: 0,
      hasActiveProjectOrHiring: false,
      skillMatchScore: 0,
      hasValidOfficialWebsite: false,
      hasVerifiedBusinessEmail: false,
      hasAvailableBusinessPhone: false,
      hasRecentOpportunitySignal: false,
      weights: DEFAULT_LEAD_SCORING_WEIGHTS,
    });
    expect(empty.overallScore).toBe(0);
    expect(empty.priorityCategory).toBe('RESEARCH_REQUIRED');
    expect(empty.breakdown.every((b) => b.earnedPoints === 0)).toBe(true);
    expect(empty.qualityDisclaimer).toMatch(/does not represent confirmed purchase intent/i);

    const full = computeTransparentLeadScore({
      hasDetectedRequirement: true,
      requirementCount: 2,
      hasActiveProjectOrHiring: true,
      skillMatchScore: 100,
      hasValidOfficialWebsite: true,
      hasVerifiedBusinessEmail: true,
      hasAvailableBusinessPhone: true,
      hasRecentOpportunitySignal: true,
      weights: DEFAULT_LEAD_SCORING_WEIGHTS,
    });
    expect(full.overallScore).toBe(100);
    expect(full.priorityCategory).toBe('HIGH_PRIORITY');
    expect(full.breakdown).toHaveLength(7);
  });

  it('validates configurable weights and tracks scoring history on recalculation', async () => {
    const badWeights = await request(app)
      .put('/api/lead-scoring/weights')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...DEFAULT_LEAD_SCORING_WEIGHTS, relevantDevelopmentRequirement: 50 });

    expect(badWeights.status).toBe(400);

    const goodWeights = await request(app)
      .put('/api/lead-scoring/weights')
      .set('Authorization', `Bearer ${token}`)
      .send({
        relevantDevelopmentRequirement: 30,
        activeProjectOrHiring: 15,
        businessAndServiceFit: 20,
        validOfficialWebsite: 10,
        verifiedBusinessEmail: 10,
        availableBusinessPhone: 5,
        recentOpportunitySignal: 10,
      });

    expect(goodWeights.status).toBe(200);
    expect(goodWeights.body.data.relevantDevelopmentRequirement).toBe(30);

    const scoreRes = await request(app)
      .post('/api/leads/lead_1/score')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(scoreRes.status).toBe(200);
    expect(scoreRes.body.data.overallScore).toBe(100);
    expect(scoreRes.body.data.priorityCategory).toBe('HIGH_PRIORITY');
    expect(scoreRes.body.data.breakdown).toHaveLength(7);

    const recalcRes = await request(app)
      .post('/api/lead-scoring/recalculate')
      .set('Authorization', `Bearer ${token}`)
      .send({ limit: 10 });

    expect(recalcRes.status).toBe(200);
    expect(recalcRes.body.data.recalculatedCount).toBe(1);

    const histRes = await request(app)
      .get('/api/leads/lead_1/score-history')
      .set('Authorization', `Bearer ${token}`);

    expect(histRes.status).toBe(200);
    expect(histRes.body.data.items).toHaveLength(2);
  });
});
