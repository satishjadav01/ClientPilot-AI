import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';
import {
  checkProviderRateLimit,
  resetProviderRateLimits,
  RetryableSearchError,
  withRetry,
} from '../src/search/rate-limiter.js';
import { SearchProviderRegistry } from '../src/search/provider-registry.js';
import type { SearchProviderAdapter } from '../src/search/types.js';
import {
  buildSearchQueryText,
  computeSearchDedupeKey,
  searchService,
} from '../src/services/search.service.js';

const storedQueries: Array<Record<string, unknown>> = [];
const storedResults = new Map<string, Record<string, unknown>>();

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      searchQuery: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `sq_${storedQueries.length + 1}`,
            ...data,
            resultCount: 0,
            executedAt: new Date(),
          };
          storedQueries.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const found = storedQueries.find((q) => q.id === where.id);
          if (found) Object.assign(found, data);
          return found;
        }),
        count: vi.fn(async () => storedQueries.length),
        findMany: vi.fn(async () => storedQueries),
      },
      searchResult: {
        createMany: vi.fn(async ({ data }: { data: Array<{ dedupeKey: string }> }) => {
          let count = 0;
          for (const row of data) {
            if (!storedResults.has(row.dedupeKey)) {
              storedResults.set(row.dedupeKey, {
                id: `sr_${storedResults.size + 1}`,
                ...row,
                createdAt: new Date(),
              });
              count += 1;
            }
          }
          return { count };
        }),
        count: vi.fn(async () => storedResults.size),
        findMany: vi.fn(async () => Array.from(storedResults.values())),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Search Engine Integration Module', () => {
  beforeEach(() => {
    storedQueries.length = 0;
    storedResults.clear();
    resetProviderRateLimits();
  });

  it('builds category + location queries and normalizes dedupe keys', () => {
    const q = buildSearchQueryText({
      category: 'HIRING_NEXTJS',
      keywords: 'SaaS agency',
      country: 'Germany',
      city: 'Berlin',
    });
    expect(q).toBe('SaaS agency Berlin Germany');

    const k1 = computeSearchDedupeKey('https://Acme.com/careers/');
    const k2 = computeSearchDedupeKey('https://acme.com/careers');
    expect(k1).toBe(k2);
  });

  it('enforces per-provider rate limits and retries transient errors', async () => {
    checkProviderRateLimit('test_provider', 2, 60_000);
    checkProviderRateLimit('test_provider', 2, 60_000);
    expect(() => checkProviderRateLimit('test_provider', 2, 60_000)).toThrow(/Rate limit exceeded/);

    let attempts = 0;
    const value = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw new RetryableSearchError('Temporary 429', 429);
        }
        return 'ok';
      },
      { maxAttempts: 3, baseDelayMs: 5 }
    );
    expect(value).toBe('ok');
    expect(attempts).toBe(2);
  });

  it('executes search via adapter, saves history, and deduplicates URLs', async () => {
    const mockAdapter: SearchProviderAdapter = {
      code: 'mock_search',
      name: 'Mock Search API',
      isConfigured: () => true,
      search: async () => [
        {
          title: 'Acme Studio — Hiring Next.js Dev',
          snippet: 'Looking for Next.js contractor',
          sourceUrl: 'https://acmestudio.io/jobs',
          domain: 'acmestudio.io',
          rawMetadata: { rank: 1 },
        },
        {
          title: 'Acme Studio Duplicate',
          snippet: 'Duplicate URL with trailing slash',
          sourceUrl: 'https://acmestudio.io/jobs/',
          domain: 'acmestudio.io',
          rawMetadata: { rank: 2 },
        },
      ],
    };

    const registry = new SearchProviderRegistry([mockAdapter]);
    const res = await searchService.executeSearch(
      'usr_1',
      {
        category: 'HIRING_NEXTJS',
        country: 'US',
        provider: 'mock_search',
      },
      registry
    );

    expect(res.fetchedCount).toBe(2);
    expect(res.insertedCount).toBe(1);
    expect(res.duplicatesSkipped).toBe(1);
    expect(storedQueries).toHaveLength(1);
    expect(storedResults.size).toBe(1);
  });

  it('exposes /api/search/providers, /results, and /history endpoints', async () => {
    const token = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });

    const provRes = await request(app)
      .get('/api/search/providers')
      .set('Authorization', `Bearer ${token}`);
    expect(provRes.status).toBe(200);
    expect(provRes.body.data.categories).toHaveLength(10);
    expect(provRes.body.data.providers.length).toBeGreaterThanOrEqual(3);

    const [resultsRes, historyRes] = await Promise.all([
      request(app).get('/api/search/results').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/search/history').set('Authorization', `Bearer ${token}`),
    ]);
    expect(resultsRes.status).toBe(200);
    expect(historyRes.status).toBe(200);
  });
});
