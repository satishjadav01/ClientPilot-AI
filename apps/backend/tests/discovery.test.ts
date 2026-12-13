import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { findCountryByNameOrCode, SUPPORTED_COUNTRIES } from '@clientpilot/shared';
import {
  classifyBusinessCategory,
  determineClientLabel,
} from '../src/discovery/company-classifier.js';
import { discoverBusinessesViaGooglePlaces } from '../src/discovery/google-places.adapter.js';
import { signAccessToken } from '../src/lib/auth.js';
import { discoveryEngineService } from '../src/services/discovery-engine.service.js';

const mockCompanies = new Map<string, Record<string, unknown>>();
const mockLeads = new Map<string, Record<string, unknown>>();
const mockKeywords = new Map<string, Record<string, unknown>>();
const mockJobs: Array<Record<string, unknown>> = [];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      leadSource: {
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => ({
          id: 'src_osm',
          ...create,
        })),
      },
      discoveryJob: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const job = { id: `job_${mockJobs.length + 1}`, ...data, createdAt: new Date() };
          mockJobs.push(job);
          return job;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const job = mockJobs.find((j) => j.id === where.id);
          if (job) Object.assign(job, data);
          return job;
        }),
        findMany: vi.fn(async () => mockJobs),
      },
      clientLead: {
        upsert: vi.fn(
          async ({
            where,
            create,
          }: {
            where: { dedupeKey: string };
            create: Record<string, unknown>;
          }) => {
            if (!mockLeads.has(where.dedupeKey)) {
              mockLeads.set(where.dedupeKey, { id: `lead_${mockLeads.size + 1}`, ...create });
            }
            return mockLeads.get(where.dedupeKey);
          }
        ),
        groupBy: vi.fn(async () => [
          { country: 'India', countryCode: 'IN', _count: { _all: 3 } },
          { country: 'Germany', countryCode: 'DE', _count: { _all: 2 } },
        ]),
      },
      company: {
        findUnique: vi.fn(async ({ where }: { where: { domain: string } }) =>
          mockCompanies.get(where.domain) ?? null
        ),
        create: vi.fn(async ({ data }: { data: { domain: string } & Record<string, unknown> }) => {
          const row = { id: `cmp_${mockCompanies.size + 1}`, ...data, createdAt: new Date() };
          mockCompanies.set(data.domain, row);
          return row;
        }),
        groupBy: vi.fn(async () => [
          { country: 'India', _count: { _all: 3 } },
          { country: 'Germany', _count: { _all: 2 } },
        ]),
      },
      searchKeyword: {
        findMany: vi.fn(async () => Array.from(mockKeywords.values())),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `kw_${mockKeywords.size + 1}`, ...data, isActive: true, createdAt: new Date() };
          mockKeywords.set(row.id as string, row);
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

describe('Company Discovery Engine', () => {
  beforeEach(() => {
    mockCompanies.clear();
    mockLeads.clear();
    mockKeywords.clear();
    mockJobs.length = 0;
  });

  it('classifies business categories and defaults to POTENTIAL_CLIENT without evidence', () => {
    expect(classifyBusinessCategory('SmileCare Dental Clinic')).toBe('HEALTHCARE');
    expect(classifyBusinessCategory('Grand Horizon Hotel')).toBe('RESTAURANT_HOSPITALITY');
    expect(classifyBusinessCategory('Shopify Boutique Store')).toBe('ECOMMERCE');

    expect(determineClientLabel(null)).toBe('POTENTIAL_CLIENT');
    expect(determineClientLabel('')).toBe('POTENTIAL_CLIENT');
    expect(determineClientLabel('Hiring Next.js agency for redesign')).toBe('CONFIRMED_NEED');
  });

  it('discovers, deduplicates by domain, and labels companies as POTENTIAL_CLIENT', async () => {
    const result = await discoveryEngineService.runDiscovery(
      'usr_1',
      {
        keyword: 'dental clinic',
        businessCategory: 'HEALTHCARE',
        country: 'Germany',
        city: 'Munich',
        industry: 'Healthcare',
        provider: 'osm',
      },
      async () => [
        {
          name: 'Munich Dental Studio',
          websiteUrl: 'https://munichdental.de',
          domain: 'munichdental.de',
          country: 'Germany',
          city: 'Munich',
          industry: 'Healthcare',
          sourceUrl: 'https://www.openstreetmap.org/node/1',
        },
        {
          name: 'Munich Dental Studio Duplicate',
          websiteUrl: 'https://www.munichdental.de',
          domain: 'munichdental.de',
          country: 'Germany',
          city: 'Munich',
          industry: 'Healthcare',
          sourceUrl: 'https://www.openstreetmap.org/node/2',
        },
      ]
    );

    expect(result.totalFound).toBe(2);
    expect(result.totalCreated).toBe(1);
    expect(result.totalDuplicates).toBe(1);

    const savedLead = Array.from(mockLeads.values())[0]!;
    expect(savedLead.clientLabel).toBe('POTENTIAL_CLIENT');
  });

  it('manages search keywords and discovery history via REST API', async () => {
    const token = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });

    const createKw = await request(app)
      .post('/api/discovery/keywords')
      .set('Authorization', `Bearer ${token}`)
      .send({
        keyword: 'boutique hotel',
        businessCategory: 'RESTAURANT_HOSPITALITY',
        country: 'Italy',
        industry: 'Hospitality',
      });

    expect(createKw.status).toBe(201);
    expect(createKw.body.data.keyword).toBe('boutique hotel');

    const [listKw, historyRes] = await Promise.all([
      request(app).get('/api/discovery/keywords').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/discovery/history').set('Authorization', `Bearer ${token}`),
    ]);

    expect(listKw.status).toBe(200);
    expect(listKw.body.data).toHaveLength(1);
    expect(historyRes.status).toBe(200);
  });

  it('provides real target markets, enforces Google Places config, and returns country stats', async () => {
    expect(SUPPORTED_COUNTRIES.length).toBeGreaterThanOrEqual(8);
    expect(findCountryByNameOrCode('IN')?.name).toBe('India');
    expect(findCountryByNameOrCode('UAE')?.code).toBe('AE');

    await expect(
      discoverBusinessesViaGooglePlaces({
        query: 'software',
        country: 'India',
        industry: 'Technology',
      })
    ).rejects.toThrow(/not configured/);

    const token = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });

    const [marketsRes, statsRes] = await Promise.all([
      request(app).get('/api/discovery/markets').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/discovery/stats/countries').set('Authorization', `Bearer ${token}`),
    ]);

    expect(marketsRes.status).toBe(200);
    expect(marketsRes.body.data.length).toBeGreaterThanOrEqual(8);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data[0].country).toBe('India');
  });
});
