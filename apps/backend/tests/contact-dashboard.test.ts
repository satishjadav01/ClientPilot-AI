import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const now = new Date('2026-12-13T05:00:00Z');

const sampleContacts = [
  {
    id: 'cnt_1',
    companyId: 'cmp_1',
    displayName: 'Alice Founder',
    jobTitle: 'CEO',
    department: 'Executive',
    businessEmail: 'alice@acme.io',
    workPhone: '+14155552671',
    phoneCountryCode: 'US',
    phoneFormatted: '+1 415 555 2671',
    linkedinUrl: null,
    emailType: 'PROFESSIONAL',
    sourceUrl: 'https://acme.io/team',
    providerCode: 'contact_page',
    verificationStatus: 'VERIFIED',
    verificationSource: 'dns_mx+libphonenumber',
    verifiedAt: now,
    isPrimary: true,
    discoveredAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    company: {
      id: 'cmp_1',
      name: 'Acme Studio',
      domain: 'acme.io',
      websiteUrl: 'https://acme.io',
      country: 'United States',
      countryCode: 'US',
    },
    verifications: [
      {
        id: 'ver_1',
        contactId: 'cnt_1',
        targetType: 'EMAIL',
        targetValue: 'alice@acme.io',
        status: 'VERIFIED',
        method: 'DNS_MX',
        source: 'dns_mx',
        syntaxValid: true,
        domainValid: true,
        mxValid: true,
        smtpValid: false,
        disposable: false,
        roleBased: false,
        phoneFormatValid: false,
        phoneCountryValid: false,
        phoneCountryCode: null,
        providerVerified: false,
        attempts: 1,
        reason: 'Syntax, domain, and MX records validated',
        checkedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
  },
  {
    id: 'cnt_2',
    companyId: 'cmp_2',
    displayName: 'Bob Sales',
    jobTitle: 'Head of Sales',
    department: 'Sales',
    businessEmail: 'sales@globex.co.uk',
    workPhone: null,
    phoneCountryCode: null,
    phoneFormatted: null,
    linkedinUrl: null,
    emailType: 'SALES',
    sourceUrl: 'https://globex.co.uk/contact',
    providerCode: 'hunter',
    verificationStatus: 'INVALID',
    verificationSource: 'dns_mx',
    verifiedAt: now,
    isPrimary: false,
    discoveredAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    company: {
      id: 'cmp_2',
      name: 'Globex UK',
      domain: 'globex.co.uk',
      websiteUrl: 'https://globex.co.uk',
      country: 'United Kingdom',
      countryCode: 'GB',
    },
    verifications: [],
  },
];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      contact: {
        count: vi.fn(async ({ where }: { where?: Record<string, unknown> }) => {
          if (!where) return sampleContacts.length;
          // Metrics queries
          const emailFilter = where.businessEmail as { not?: null } | undefined;
          const phoneFilter = where.workPhone as { not?: null } | undefined;
          const statusFilter = where.verificationStatus as string | { in?: string[] } | undefined;

          if (emailFilter || phoneFilter || statusFilter) {
            return sampleContacts.filter((c) => {
              if (emailFilter?.not === null && !c.businessEmail) return false;
              if (phoneFilter?.not === null && !c.workPhone) return false;
              if (typeof statusFilter === 'string' && c.verificationStatus !== statusFilter) {
                return false;
              }
              if (
                statusFilter &&
                typeof statusFilter === 'object' &&
                Array.isArray(statusFilter.in) &&
                !statusFilter.in.includes(c.verificationStatus)
              ) {
                return false;
              }
              return true;
            }).length;
          }
          return sampleContacts.length;
        }),
        findMany: vi.fn(async ({ skip = 0, take = 20 }: { skip?: number; take?: number }) =>
          sampleContacts.slice(skip, skip + take)
        ),
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) =>
          sampleContacts.find((c) => c.id === where.id) ?? null
        ),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const existing = sampleContacts.find((c) => c.id === where.id);
          return { ...existing, ...data };
        }),
      },
      company: {
        count: vi.fn(async ({ where }: { where?: { contacts?: { some?: unknown; none?: unknown } } }) => {
          if (where?.contacts?.some) return 2;
          if (where?.contacts?.none) return 3;
          return 5;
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

describe('Contact Management Dashboard API', () => {
  const userToken = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });
  const adminToken = signAccessToken({
    id: 'adm_1',
    email: 'admin@clientpilot.ai',
    role: 'ADMIN',
  });

  it('requires authentication for contact dashboard routes', async () => {
    const res = await request(app).get('/api/contacts/dashboard-metrics');
    expect(res.status).toBe(401);
  });

  it('returns real database contact dashboard metrics', async () => {
    const res = await request(app)
      .get('/api/contacts/dashboard-metrics')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      totalDiscoveredEmails: 2,
      verifiedBusinessEmails: 1,
      unverifiedEmails: 0,
      invalidEmails: 1,
      totalDiscoveredPhones: 1,
      verifiedPhoneRecords: 1,
      companiesWithContacts: 2,
      companiesWithoutContacts: 3,
    });
  });

  it('supports filtering, pagination, contact detail, and CSV export', async () => {
    const listRes = await request(app)
      .get('/api/contacts?page=1&limit=10&hasEmail=true&hasPhone=true&country=United%20States&verificationStatus=VERIFIED')
      .set('Authorization', `Bearer ${userToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(2);
    expect(listRes.body.data.page).toBe(1);
    expect(listRes.body.data.limit).toBe(10);

    const detailRes = await request(app)
      .get('/api/contacts/cnt_1')
      .set('Authorization', `Bearer ${userToken}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.sourceUrl).toBe('https://acme.io/team');
    expect(detailRes.body.data.company.name).toBe('Acme Studio');
    expect(detailRes.body.data.verifications).toHaveLength(1);

    const csvRes = await request(app)
      .get('/api/contacts/export/csv')
      .set('Authorization', `Bearer ${userToken}`);

    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.text).toContain('Name,Job Title,Company,Domain,Country,Business Email');
    expect(csvRes.text).toContain('Alice Founder');
    expect(csvRes.text).toContain('https://acme.io/team');
  });

  it('enforces role-based permissions on contact deletion', async () => {
    const forbidden = await request(app)
      .delete('/api/contacts/cnt_1')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);

    const allowed = await request(app)
      .delete('/api/contacts/cnt_1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);
  });
});
