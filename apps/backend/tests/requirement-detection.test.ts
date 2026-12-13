import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const mockRequirements: Array<Record<string, unknown>> = [];
let mockOpportunities: string[] = [];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      company: {
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'cmp_1'
            ? {
                id: 'cmp_1',
                name: 'Acme Studio',
                domain: 'acmestudio.io',
                websiteUrl: 'https://acmestudio.io',
                industry: 'Technology',
                businessCategory: 'TECHNOLOGY',
                country: 'United States',
                description: 'Building custom SaaS and CRM tools',
                sourceUrl: 'https://acmestudio.io',
                developmentOpportunities: mockOpportunities,
                discoveredAt: new Date(),
                createdAt: new Date(),
                updatedAt: new Date(),
                websiteAudits: [],
                technologies: [],
                leads: [],
                contacts: [],
                leadScores: [],
                detectedRequirements: mockRequirements,
                _count: { leads: 0, contacts: 0, websiteAudits: 0 },
              }
            : null
        ),
        update: vi.fn(async ({ data }: { data: { developmentOpportunities?: string[] } }) => {
          if (data.developmentOpportunities) {
            mockOpportunities = data.developmentOpportunities;
          }
          return { id: 'cmp_1', developmentOpportunities: mockOpportunities };
        }),
      },
      searchResult: {
        findMany: vi.fn(async () => [
          {
            title: 'Acme Studio CRM Job',
            snippet: 'Seeking CRM and API integration help',
            sourceUrl: 'https://jobs.example.com/acme',
          },
        ]),
      },
      detectedRequirement: {
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => {
          const row = {
            id: `req_${mockRequirements.length + 1}`,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...create,
          };
          mockRequirements.push(row);
          return row;
        }),
        findMany: vi.fn(async () =>
          mockRequirements.map((r) => ({
            ...r,
            company: { id: 'cmp_1', name: 'Acme Studio', domain: 'acmestudio.io' },
          }))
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

describe('AI Development Requirement Detection Engine', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockRequirements.length = 0;
    mockOpportunities = [];
  });

  it('detects, persists, and exposes evidence-backed development requirements', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          company_name: 'Acme Studio',
          website_url: 'https://acmestudio.io',
          requirements: [
            {
              category: 'CRM_DEVELOPMENT',
              title: 'Custom CRM & Pipeline Management',
              observed_facts: ["Public source mentions CRM/pipeline needs: 'Seeking CRM and API integration help'."],
              evidence_summary: "Public source mentions CRM/pipeline needs: 'Seeking CRM and API integration help'.",
              source_url: 'https://jobs.example.com/acme',
              potential_service: 'Custom CRM Development & Sales Workflow Integration',
              confidence_score: 76,
              hypothesis_reason: 'AI Hypothesis: Public references to CRM workflows suggest potential CRM support value.',
              detected_by_model: 'evidence-requirement-engine-v1',
              detected_at: '2026-12-13T05:55:00Z',
            },
          ],
          disclaimer: 'Observed facts are separated from AI-generated hypotheses.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const detectRes = await request(app)
      .post('/api/companies/cmp_1/detect-requirements')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(detectRes.status).toBe(200);
    expect(detectRes.body.data.detectedCount).toBe(1);
    expect(detectRes.body.data.requirements[0].observedFacts).toHaveLength(1);
    expect(detectRes.body.data.requirements[0].sourceUrl).toBe('https://jobs.example.com/acme');
    expect(mockOpportunities).toContain('Custom CRM & Pipeline Management');

    const listRes = await request(app)
      .get('/api/ai/requirements?companyId=cmp_1')
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);

    const profileRes = await request(app)
      .get('/api/companies/cmp_1')
      .set('Authorization', `Bearer ${token}`);

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.detectedRequirements).toHaveLength(1);

    fetchSpy.mockRestore();
  });
});
