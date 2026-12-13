import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const mockAudits: Array<Record<string, unknown>> = [];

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
                developmentOpportunities: [],
              }
            : null
        ),
        update: vi.fn(async () => ({ id: 'cmp_1' })),
      },
      websiteAudit: {
        count: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
          if (!where) return mockAudits.length;
          return mockAudits.filter((a) => {
            if (where.status && a.status !== where.status) return false;
            if (where.mobileFriendly !== undefined && a.mobileFriendly !== where.mobileFriendly) {
              return false;
            }
            if (where.sslValid !== undefined && a.sslValid !== where.sslValid) return false;
            return true;
          }).length;
        }),
        findMany: vi.fn(async () => mockAudits),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          mockAudits.find((a) => a.id === where.id) ?? null
        ),
        aggregate: vi.fn(async () => ({ _avg: { seoScore: 82 } })),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `aud_${mockAudits.length + 1}`,
            companyId: 'cmp_1',
            auditedAt: new Date(),
            company: { id: 'cmp_1', name: 'Acme Studio', domain: 'acmestudio.io' },
            ...data,
          };
          mockAudits.push(row);
          return row;
        }),
      },
      agentExecution: {
        create: vi.fn(async () => ({ id: 'exe_1' })),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Website Analysis API', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockAudits.length = 0;
  });

  it('triggers a website audit via FastAPI and stores findings, issues, opportunities, and status', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          url: 'https://acmestudio.io',
          status: 'COMPLETED',
          http_status: 200,
          ssl_valid: true,
          mobile_friendly: true,
          load_time_ms: 420,
          tech_stack: ['Next.js'],
          seo_score: 85,
          findings: { availability: { reachable: true } },
          issues: [{ severity: 'LOW', category: 'seo', title: 'Missing canonical', description: '...' }],
          opportunities: [
            {
              category: 'Lead Conversion',
              title: 'Add contact form',
              impact: 'HIGH',
              recommendation: 'Embed form',
            },
          ],
          screenshot_base64: 'data:image/jpeg;base64,abc',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await request(app)
      .post('/api/website-audits')
      .set('Authorization', `Bearer ${token}`)
      .send({ companyId: 'cmp_1', captureScreenshot: true });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('COMPLETED');
    expect(res.body.data.seoScore).toBe(85);
    expect(res.body.data.issues).toHaveLength(1);
    expect(res.body.data.opportunities).toHaveLength(1);
    expect(res.body.data.screenshotBase64).toContain('data:image/jpeg;base64');

    const statsRes = await request(app)
      .get('/api/website-audits/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalAudits).toBe(1);
    expect(statsRes.body.data.completedAudits).toBe(1);

    const detailRes = await request(app)
      .get('/api/website-audits/aud_1')
      .set('Authorization', `Bearer ${token}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.url).toBe('https://acmestudio.io');

    fetchSpy.mockRestore();
  });
});
