import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const mockRecommendations: Array<Record<string, unknown>> = [];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      clientLead: {
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'lead_1'
            ? {
                id: 'lead_1',
                companyId: 'cmp_1',
                status: 'QUALIFIED',
                clientLabel: 'CONFIRMED_NEED',
                evidenceSummary: 'Audit observed mobile overflow',
                sourceType: 'WEB_SEARCH',
                country: 'United States',
                city: 'Austin',
                industry: 'Technology',
                notes: null,
                createdAt: new Date(),
                company: {
                  id: 'cmp_1',
                  name: 'Acme Studio',
                  domain: 'acmestudio.io',
                  websiteUrl: 'https://acmestudio.io',
                  industry: 'Technology',
                  country: 'United States',
                  websiteAudits: [],
                  technologies: [],
                  detectedRequirements: [
                    {
                      category: 'CRM_DEVELOPMENT',
                      title: 'Custom CRM',
                      observedFacts: ['Public listing mentions CRM'],
                      sourceUrl: 'https://acmestudio.io/careers',
                    },
                  ],
                  researchReports: [],
                },
                source: { name: 'Google', code: 'google' },
                contacts: [
                  {
                    id: 'cnt_1',
                    displayName: 'Alice',
                    jobTitle: 'CEO',
                    businessEmail: 'alice@acmestudio.io',
                    workPhone: null,
                    verificationStatus: 'VERIFIED',
                  },
                ],
                leadScores: [{ id: 'sc_1', overallScore: 85, priorityCategory: 'HIGH_PRIORITY', scoredAt: new Date() }],
                recommendations: mockRecommendations,
              }
            : null
        ),
      },
      clientRecommendation: {
        deleteMany: vi.fn(async () => {
          mockRecommendations.length = 0;
          return { count: 0 };
        }),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: `rec_${mockRecommendations.length + 1}`,
            generatedAt: now,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          mockRecommendations.push(row);
          return row;
        }),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('AI Client Recommendation Engine', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockRecommendations.length = 0;
  });

  it('generates, persists, and displays personalized recommendations in the lead profile', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          company_name: 'Acme Studio',
          recommendations: [
            {
              why_potential_client: 'Acme Studio has verified contact and CRM requirement evidence.',
              potential_problem: 'Public listing mentions CRM workflow gaps.',
              recommended_service: 'CRM and admin dashboards',
              proposed_technical_solution: 'Build React/Next.js CRM dashboard with Node.js + PostgreSQL.',
              estimated_complexity: 'HIGH',
              relevant_skills: ['React.js', 'Next.js', 'Node.js', 'PostgreSQL'],
              supporting_evidence: ['Public listing mentions CRM'],
              evidence_urls: ['https://acmestudio.io/careers'],
              suggested_first_contact_approach: 'Share concise technical summary without assuming budget.',
              model_used: 'grounded-recommender-v1',
            },
          ],
          disclaimer: 'No requirements, budgets, or deadlines invented.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const genRes = await request(app)
      .post('/api/leads/lead_1/recommendations')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(genRes.status).toBe(201);
    expect(genRes.body.data.generatedCount).toBe(1);
    expect(genRes.body.data.recommendations[0].estimatedComplexity).toBe('HIGH');

    const leadRes = await request(app)
      .get('/api/leads/lead_1')
      .set('Authorization', `Bearer ${token}`);

    expect(leadRes.status).toBe(200);
    expect(leadRes.body.data.recommendations).toHaveLength(1);
    expect(leadRes.body.data.recommendations[0].recommendedService).toBe('CRM and admin dashboards');

    fetchSpy.mockRestore();
  });
});
