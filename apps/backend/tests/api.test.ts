import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';
import { buildPaginationMeta, normalizePagination } from '../src/utils/pagination.js';
import { AppError } from '../src/utils/app-error.js';
import { toCsv } from '../src/utils/csv.js';

const mockCompanies = [
  {
    id: 'cmp_1',
    name: 'Acme Cloud GmbH',
    domain: 'acmecloud.de',
    websiteUrl: 'https://acmecloud.de',
    industry: 'B2B SaaS',
    businessCategory: 'TECHNOLOGY',
    country: 'Germany',
    city: 'Berlin',
    employeeRange: '50-200',
    description: 'Cloud infrastructure provider',
    sourceUrl: 'https://acmecloud.de',
    discoveredAt: new Date('2026-01-01T00:00:00Z'),
    createdAt: new Date('2026-01-01T00:00:00Z'),
    _count: { leads: 1, contacts: 2, websiteAudits: 1 },
  },
];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      company: {
        count: vi.fn(async () => mockCompanies.length),
        findMany: vi.fn(async () => mockCompanies),
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) =>
          mockCompanies.find((c) => c.id === where.id) ?? null
        ),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
          id: 'cmp_new',
          ...data,
          createdAt: new Date(),
        })),
      },
      leadSource: {
        findMany: vi.fn(async () => []),
      },
      notification: {
        count: vi.fn(async () => 0),
        findMany: vi.fn(async () => []),
      },
      activityLog: {
        count: vi.fn(async () => 0),
        findMany: vi.fn(async () => []),
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Pagination & AppError Unit Tests', () => {
  it('normalizes pagination bounds and safe sort fields', () => {
    const params = normalizePagination(
      { page: 0, limit: 500, sortBy: 'maliciousField', sortOrder: 'asc', search: '  saas  ' },
      ['createdAt', 'name']
    );
    expect(params.page).toBe(1);
    expect(params.limit).toBe(100);
    expect(params.sortBy).toBe('createdAt');
    expect(params.sortOrder).toBe('asc');
    expect(params.search).toBe('saas');

    const meta = buildPaginationMeta(45, 2, 20);
    expect(meta.totalPages).toBe(3);
  });

  it('constructs structured AppError instances', () => {
    const err = AppError.notFound('Company missing');
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
  });

  it('escapes CSV values properly per RFC-4180', () => {
    const csv = toCsv(['Name', 'Notes'], [['Acme, Inc.', 'Said "hello"']]);
    expect(csv).toContain('"Acme, Inc."');
    expect(csv).toContain('"Said ""hello"""');
  });
});

describe('Modular REST API Integration Tests', () => {
  let userToken: string;

  beforeEach(() => {
    userToken = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });
  });

  it('serves OpenAPI JSON specification at /api/docs.json', async () => {
    const res = await request(app).get('/api/docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/api/companies']).toBeDefined();
  });

  it('lists companies with pagination metadata and consistent response envelope', async () => {
    const res = await request(app)
      .get('/api/companies?page=1&limit=10&sortBy=name&sortOrder=asc')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.meta.totalPages).toBe(1);
  });

  it('returns 404 via centralized error handler for missing company', async () => {
    const res = await request(app)
      .get('/api/companies/nonexistent_id')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('validates request body with Zod on POST /api/companies', async () => {
    const res = await request(app)
      .post('/api/companies')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'A' }); // missing required fields

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('BAD_REQUEST');
  });

  it('enforces RBAC on POST /api/lead-sources (403 for USER)', async () => {
    const res = await request(app)
      .post('/api/lead-sources')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Custom Source',
        code: 'custom_source',
        sourceType: 'DIRECTORY',
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('lists notifications and activity logs for authenticated user', async () => {
    const [notifRes, activityRes] = await Promise.all([
      request(app).get('/api/notifications').set('Authorization', `Bearer ${userToken}`),
      request(app).get('/api/activity').set('Authorization', `Bearer ${userToken}`),
    ]);

    expect(notifRes.status).toBe(200);
    expect(notifRes.body.success).toBe(true);
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.success).toBe(true);
  });

  it('exports companies as CSV with text/csv content type', async () => {
    const res = await request(app)
      .get('/api/companies/export/csv')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('Acme Cloud GmbH');
  });

  it('returns 404 ROUTE_NOT_FOUND for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
  });
});
