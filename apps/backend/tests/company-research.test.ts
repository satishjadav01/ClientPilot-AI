import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const mockResearchRows: Array<Record<string, unknown>> = [];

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
                description: 'B2B software studio',
                developmentOpportunities: [],
                discoveredAt: new Date(),
                createdAt: new Date(),
                updatedAt: new Date(),
                websiteAudits: [],
                technologies: [],
                detectedRequirements: [],
                leads: [],
                contacts: [],
                leadScores: [],
                researchReports: mockResearchRows,
                _count: { leads: 0, contacts: 0, websiteAudits: 0 },
              }
            : null
        ),
      },
      searchResult: {
        findMany: vi.fn(async () => [
          {
            title: 'Acme Hiring',
            snippet: 'Hiring Python and PostgreSQL engineer for portal project',
            sourceUrl: 'https://acmestudio.io/careers',
          },
        ]),
      },
      companyResearch: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: `res_${mockResearchRows.length + 1}`,
            researchedAt: now,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          mockResearchRows.push(row);
          return row;
        }),
      },
      agentExecution: {
        create: vi.fn(async () => ({ id: 'exec_1' })),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('AI Company Research Agent', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockResearchRows.length = 0;
  });

  it('researches company, compares skills, persists to PostgreSQL, and displays on company profile', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          company_summary: 'Acme Studio builds B2B web software.',
          business_model: 'B2B agency',
          industry: 'Technology',
          products_and_services: ['Web portals'],
          target_customers: ['SaaS companies'],
          technology_signals: ['WordPress (HIGH)'],
          advertised_projects: ['Client portal project'],
          hiring_signals: ['Hiring Python and PostgreSQL engineer'],
          business_opportunities: ['Database-Driven Web Application'],
          software_requirements: ['Database-Driven Web Application'],
          relevant_services: ['Database-Driven Web Application (PostgreSQL / MongoDB)'],
          skill_alignment: [
            {
              requirement: 'Database-Driven Web Application',
              matched_skills: ['Node.js', 'Python', 'PostgreSQL', 'MongoDB'],
              service_offered: 'Database-Driven Web Application (PostgreSQL / MongoDB)',
              fit_level: 'HIGH',
            },
          ],
          skill_match_score: 95,
          evidence_urls: ['https://acmestudio.io', 'https://acmestudio.io/careers'],
          research_confidence: 82,
          uncertainty_notes: [],
          model_used: 'gpt-4o-mini',
          total_tokens: 450,
          estimated_cost_usd: 0.00018,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await request(app)
      .post('/api/companies/cmp_1/research')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(201);
    expect(res.body.data.skillMatchScore).toBe(95);
    expect(res.body.data.researchConfidence).toBe(82);
    expect(mockResearchRows).toHaveLength(1);

    const profileRes = await request(app)
      .get('/api/companies/cmp_1')
      .set('Authorization', `Bearer ${token}`);

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.researchReports).toHaveLength(1);
    expect(profileRes.body.data.researchReports[0].skillAlignment[0].matchedSkills).toContain(
      'PostgreSQL'
    );

    fetchSpy.mockRestore();
  });
});
