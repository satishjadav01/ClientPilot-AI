import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const mockAudits = [
  {
    id: 'aud_1',
    companyId: 'cmp_1',
    url: 'http://acmestudio.io',
    status: 'COMPLETED',
    httpStatus: 200,
    sslValid: false,
    mobileFriendly: false,
    loadTimeMs: 4200,
    techStack: ['WordPress'],
    seoScore: 55,
    findings: {
      availability: { reachable: true },
      pageStructure: { semanticLandmarks: 1, hasHeader: true, hasMain: false, hasFooter: false, h1Count: 0 },
      navigation: { navCount: 1, navLinkCount: 3 },
      visibleContent: { wordCount: 120, title: 'Acme' },
      mobileResponsiveness: { hasViewportMeta: false, mobileHorizontalOverflow: true },
      loadingBehavior: { domContentLoadedMs: 2100, redirectCount: 1, resourceErrorCount: 0 },
      seoBasics: { title: 'Acme', hasMetaDescription: false, hasCanonical: false, hasOpenGraph: false, h1Count: 0 },
      accessibilityBasics: { accessibilityScore: 70, hasLangAttr: true, imagesTotal: 2, imagesMissingAlt: 1, inputsWithoutLabel: 0, buttonsWithoutLabel: 0 },
      forms: { hasContactForm: false },
      contactInformation: { hasPublicContactInfo: true },
      ecommerce: { hasEcommerce: false },
      lighthouse: { measured: false },
    },
    issues: [
      { severity: 'HIGH', category: 'security', title: 'Missing HTTPS / SSL', description: 'No HTTPS' },
      { severity: 'HIGH', category: 'mobile', title: 'Poor mobile responsiveness', description: 'No viewport' },
    ],
    opportunities: [
      { category: 'Security', title: 'Enable HTTPS', impact: 'HIGH', recommendation: 'Add TLS cert' },
    ],
    auditedAt: new Date('2026-12-10T10:00:00Z'),
    company: {
      id: 'cmp_1',
      name: 'Acme Studio',
      domain: 'acmestudio.io',
      websiteUrl: 'https://acmestudio.io',
      sourceUrl: 'https://acmestudio.io/about',
      technologies: [
        {
          id: 'tech_1',
          name: 'WordPress',
          category: 'CMS',
          source: 'html_dom',
          confidence: 'HIGH',
          confidenceScore: 95,
          indicatorOnly: false,
          note: null,
          detectedAt: new Date('2026-12-10T10:00:00Z'),
        },
      ],
    },
  },
  {
    id: 'aud_2',
    companyId: 'cmp_1',
    url: 'https://acmestudio.io',
    status: 'COMPLETED',
    httpStatus: 200,
    sslValid: true,
    mobileFriendly: true,
    loadTimeMs: 950,
    techStack: ['Next.js', 'Cloudflare'],
    seoScore: 90,
    findings: {
      lighthouse: { measured: false },
    },
    issues: [],
    opportunities: [],
    auditedAt: new Date('2026-12-13T10:00:00Z'),
    company: {
      id: 'cmp_1',
      name: 'Acme Studio',
      domain: 'acmestudio.io',
      websiteUrl: 'https://acmestudio.io',
      sourceUrl: null,
      technologies: [],
    },
  },
];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      websiteAudit: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          mockAudits.find((a) => a.id === where.id) ?? null
        ),
        findMany: vi.fn(async () => mockAudits),
        count: vi.fn(async () => mockAudits.length),
        aggregate: vi.fn(async () => ({ _avg: { seoScore: 72.5 } })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Website Audit & Reporting Module', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  it('generates a 10-section structured report citing URLs and never fabricating Lighthouse scores', async () => {
    const res = await request(app)
      .get('/api/website-audits/aud_1/report')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const report = res.body.data;
    expect(report.lighthouseMeasured).toBe(false);
    expect(report.lighthouseScores).toBeNull();
    expect(report.performanceDisclaimer).toMatch(/not measured/i);
    expect(report.citedUrls).toContain('http://acmestudio.io');
    expect(report.citedUrls).toContain('https://acmestudio.io');
    expect(Object.keys(report.sections)).toEqual([
      'websiteOverview',
      'designObservations',
      'mobileResponsiveness',
      'performanceObservations',
      'seoObservations',
      'accessibilityObservations',
      'technologyDetection',
      'missingFunctionality',
      'potentialDevelopmentOpportunities',
      'suggestedImprovements',
    ]);
    expect(report.sections.missingFunctionality).toContain('HTTPS / TLS encryption');
  });

  it('compares two audits with score/timing deltas, issue diffs, and tech diffs', async () => {
    const res = await request(app)
      .get('/api/website-audits/compare?baseId=aud_1&targetId=aud_2')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.deltas.seoScoreDelta).toBe(35);
    expect(res.body.data.deltas.loadTimeMsDelta).toBe(-3250);
    expect(res.body.data.resolvedIssues).toHaveLength(2);
    expect(res.body.data.addedTechnologies).toEqual(['Next.js', 'Cloudflare']);
    expect(res.body.data.removedTechnologies).toEqual(['WordPress']);
  });

  it('exports a valid PDF report and returns dashboard chart stats', async () => {
    const pdfRes = await request(app)
      .get('/api/website-audits/aud_1/export/pdf')
      .set('Authorization', `Bearer ${token}`);

    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toMatch(/application\/pdf/);
    expect(pdfRes.body.toString('utf8').startsWith('%PDF-1.4')).toBe(true);

    const statsRes = await request(app)
      .get('/api/website-audits/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.recentTrend.length).toBeGreaterThan(0);
    expect(statsRes.body.data.seoDistribution.length).toBeGreaterThan(0);
  });
});
