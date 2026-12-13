import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const mockTechnologies: Array<Record<string, unknown>> = [];
let mockCompanyOpportunities: string[] = [];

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
                developmentOpportunities: mockCompanyOpportunities,
                discoveredAt: new Date(),
                createdAt: new Date(),
                updatedAt: new Date(),
                leads: [],
                contacts: [],
                websiteAudits: [],
                leadScores: [],
                technologies: mockTechnologies,
                _count: { leads: 0, contacts: 0, websiteAudits: 0 },
              }
            : null
        ),
        update: vi.fn(async ({ data }: { data: { developmentOpportunities?: string[] } }) => {
          if (data.developmentOpportunities) {
            mockCompanyOpportunities = data.developmentOpportunities;
          }
          return { id: 'cmp_1', developmentOpportunities: mockCompanyOpportunities };
        }),
      },
      companyTechnology: {
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => {
          const row = { id: `tech_${mockTechnologies.length + 1}`, ...create };
          mockTechnologies.push(row);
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

describe('Website Technology Detection', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockTechnologies.length = 0;
    mockCompanyOpportunities = [];
  });

  it('persists detected technologies with source, confidence, date and exposes them on company profile', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          url: 'https://acmestudio.io',
          status: 'COMPLETED',
          technologies: [
            {
              name: 'Next.js',
              category: 'Frontend Framework',
              source: 'html_dom',
              confidence: 'HIGH',
              confidence_score: 95,
              indicator_only: false,
              detected_at: '2026-12-13T05:00:00Z',
            },
            {
              name: 'Node.js (Indicator)',
              category: 'Backend Indicator',
              source: 'http_headers',
              confidence: 'MEDIUM',
              confidence_score: 65,
              indicator_only: true,
              note: 'Runtime indicator from HTTP response headers; not confirmed from frontend HTML.',
              detected_at: '2026-12-13T05:00:00Z',
            },
          ],
          opportunities: [
            {
              category: 'Integration',
              title: 'Implement web analytics & conversion tracking',
              impact: 'MEDIUM',
              recommendation: 'Add GA4',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const detectRes = await request(app)
      .post('/api/companies/cmp_1/detect-tech')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(detectRes.status).toBe(200);
    expect(detectRes.body.data.technologies).toHaveLength(2);
    expect(mockTechnologies).toHaveLength(2);
    expect(mockCompanyOpportunities).toContain('Implement web analytics & conversion tracking');

    const profileRes = await request(app)
      .get('/api/companies/cmp_1')
      .set('Authorization', `Bearer ${token}`);

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.technologies).toHaveLength(2);
    expect(profileRes.body.data.technologies[0].name).toBe('Next.js');
    expect(profileRes.body.data.technologies[1].indicatorOnly).toBe(true);

    fetchSpy.mockRestore();
  });
});
