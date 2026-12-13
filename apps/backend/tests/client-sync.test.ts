import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';
import {
  clientSyncService,
  normalizeCompanyDomain,
  normalizeCompanyName,
  shouldPreserveExistingContact,
} from '../src/services/client-sync.service.js';

const mockCompanies: Array<Record<string, unknown>> = [];
const mockLeads: Array<Record<string, unknown>> = [];
const mockNotifications: Array<Record<string, unknown>> = [];
const mockSyncRuns: Array<Record<string, unknown>> = [];
const mockFailedRecords: Array<Record<string, unknown>> = [];
const mockQuotas = new Map<string, Record<string, unknown>>();

vi.mock('../src/services/email-discovery.service.js', () => ({
  emailDiscoveryService: {
    getProviders: vi.fn(() => []),
    discoverForCompany: vi.fn(async () => ({ foundCount: 0, createdCount: 0 })),
  },
}));
vi.mock('../src/services/phone-discovery.service.js', () => ({
  phoneDiscoveryService: {
    getProviders: vi.fn(() => []),
    discoverForCompany: vi.fn(async () => ({ foundCount: 0, createdCount: 0 })),
    getHistory: vi.fn(async () => []),
  },
}));
vi.mock('../src/services/contact-verification.service.js', () => ({
  contactVerificationService: {
    getProviders: vi.fn(() => ({ emailProviders: [], phoneProviders: [], disclaimers: {} })),
    verifyBulk: vi.fn(async () => ({ processedCount: 0, skippedCount: 0 })),
    getStats: vi.fn(async () => ({})),
    listHistory: vi.fn(async () => []),
  },
}));
vi.mock('../src/services/ai-analysis.service.js', () => ({
  aiAnalysisService: {
    runWebsiteAudit: vi.fn(async () => ({ id: 'aud_1', status: 'COMPLETED', seoScore: 80 })),
    detectDevelopmentRequirements: vi.fn(async () => ({ detectedCount: 0 })),
  },
}));
vi.mock('../src/services/lead-scoring.service.js', () => ({
  leadScoringService: {
    scoreLead: vi.fn(async () => ({ overallScore: 75, priorityCategory: 'MEDIUM_PRIORITY' })),
  },
}));

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      providerQuota: {
        findMany: vi.fn(async () => Array.from(mockQuotas.values())),
        findUnique: vi.fn(async ({ where }: { where: { providerCode: string } }) =>
          mockQuotas.get(where.providerCode) ?? null
        ),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          mockQuotas.set(String(data.providerCode), data);
          return data;
        }),
        upsert: vi.fn(async ({ where, update, create }: { where: { providerCode: string }; update: Record<string, unknown>; create: Record<string, unknown> }) => {
          const existing = mockQuotas.get(where.providerCode);
          const row = existing ? { ...existing, ...update } : create;
          mockQuotas.set(where.providerCode, row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { providerCode: string }; data: Record<string, unknown> }) => {
          const existing = mockQuotas.get(where.providerCode);
          const updated = { ...existing, ...data };
          mockQuotas.set(where.providerCode, updated);
          return updated;
        }),
      },
      leadSource: {
        upsert: vi.fn(async ({ where }: { where: { code: string } }) => ({
          id: `src_${where.code}`,
          code: where.code,
        })),
      },
      company: {
        findFirst: vi.fn(async ({ where }: { where: { OR?: Array<{ domain?: string }> } }) => {
          const domain = where.OR?.[0]?.domain;
          return mockCompanies.find((c) => c.domain === domain) ?? null;
        }),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `cmp_${mockCompanies.length + 1}`, ...data };
          mockCompanies.push(row);
          return row;
        }),
      },
      contact: {
        findFirst: vi.fn(async () => null),
      },
      clientLead: {
        findFirst: vi.fn(async ({ where }: { where: { OR?: Array<{ dedupeKey?: string; companyId?: string }> } }) => {
          const key = where.OR?.[0]?.dedupeKey;
          return mockLeads.find((l) => l.dedupeKey === key) ?? null;
        }),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `lead_${mockLeads.length + 1}`, ...data };
          mockLeads.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = mockLeads.findIndex((l) => l.id === where.id);
          mockLeads[idx] = { ...mockLeads[idx], ...data };
          return mockLeads[idx];
        }),
      },
      notification: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          mockNotifications.push(data);
          return data;
        }),
      },
      syncRun: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `sync_${mockSyncRuns.length + 1}`, startedAt: new Date(), ...data };
          mockSyncRuns.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = mockSyncRuns.findIndex((r) => r.id === where.id);
          mockSyncRuns[idx] = { ...mockSyncRuns[idx], ...data };
          return mockSyncRuns[idx];
        }),
        count: vi.fn(async () => mockSyncRuns.length),
        aggregate: vi.fn(async () => ({
          _sum: {
            newLeadsCount: mockSyncRuns.reduce((a, r) => a + Number(r.newLeadsCount ?? 0), 0),
            qualifiedLeadsCount: mockSyncRuns.reduce((a, r) => a + Number(r.qualifiedLeadsCount ?? 0), 0),
            duplicatesSkipped: mockSyncRuns.reduce((a, r) => a + Number(r.duplicatesSkipped ?? 0), 0),
          },
        })),
        findFirst: vi.fn(async () => mockSyncRuns[0] ?? null),
        findMany: vi.fn(async () => mockSyncRuns),
      },
      syncFailedRecord: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `fail_${mockFailedRecords.length + 1}`, createdAt: new Date(), resolved: false, attempts: 1, ...data };
          mockFailedRecords.push(row);
          return row;
        }),
        findMany: vi.fn(async () => mockFailedRecords),
        count: vi.fn(async () => mockFailedRecords.filter((f) => !f.resolved).length),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Automatic Client Synchronization System', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockCompanies.length = 0;
    mockLeads.length = 0;
    mockNotifications.length = 0;
    mockSyncRuns.length = 0;
    mockFailedRecords.length = 0;
    mockQuotas.clear();
  });

  it('normalizes domains/names and protects verified contacts from lower-quality overwrites', () => {
    expect(normalizeCompanyDomain('https://WWW.AcmeStudio.io/about')).toBe('acmestudio.io');
    expect(normalizeCompanyName('  Acme   Studio  ')).toBe('Acme Studio');

    expect(shouldPreserveExistingContact('VERIFIED', 'hunter', 'dns_mx', 'UNVERIFIED')).toBe(true);
    expect(shouldPreserveExistingContact('UNVERIFIED', 'manual', 'manual', 'UNVERIFIED')).toBe(true);
    expect(shouldPreserveExistingContact('UNVERIFIED', 'osm', null, 'VERIFIED')).toBe(false);
  });

  it('runs idempotent 13-step sync, marks only genuinely new leads, and records failed records', async () => {
    const candidate = {
      name: 'Acme Studio',
      websiteUrl: 'https://www.acmestudio.io',
      domain: 'www.acmestudio.io',
      country: 'United States',
      industry: 'Technology',
      sourceUrl: 'https://www.acmestudio.io',
      providerCode: 'osm',
    };
    const badCandidate = {
      name: '',
      websiteUrl: '',
      domain: '',
      country: 'United States',
      industry: 'Technology',
      sourceUrl: '',
      providerCode: 'osm',
    };

    const first = await clientSyncService.runSync(
      { provider: 'osm', country: 'United States', industry: 'Technology' },
      'usr_1',
      async () => [candidate, badCandidate]
    );

    expect(first.status).toBe('COMPLETED');
    expect(first.newCompaniesCount).toBe(1);
    expect(first.newLeadsCount).toBe(1);
    expect(first.qualifiedLeadsCount).toBe(1);
    expect(first.failedCount).toBe(1);
    expect(mockNotifications).toHaveLength(1);
    expect(mockFailedRecords).toHaveLength(1);
    expect(Array.isArray(first.stepHistory)).toBe(true);
    expect((first.stepHistory as unknown[]).length).toBe(13);

    // Second run with same candidate must be idempotent and NOT mark as new or send notification
    const second = await clientSyncService.runSync(
      { provider: 'osm', country: 'United States', industry: 'Technology' },
      'usr_1',
      async () => [candidate]
    );

    expect(second.existingCompaniesCount).toBe(1);
    expect(second.newLeadsCount).toBe(0);
    expect(second.duplicatesSkipped).toBe(1);
    expect(mockNotifications).toHaveLength(1);
  });

  it('enforces provider quota limits and exposes sync stats API', async () => {
    mockQuotas.set('osm', {
      providerCode: 'osm',
      dailyLimit: 1,
      usedToday: 1,
      windowResetAt: new Date(),
    });

    await expect(clientSyncService.checkAndConsumeQuota('osm')).rejects.toThrow(/quota exceeded/i);

    const statsRes = await request(app)
      .get('/api/sync/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalRuns).toBe(0);
  });
});
