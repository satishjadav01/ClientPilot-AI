import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { extractEmailsFromHtml } from '../src/email-discovery/contact-page-analyzer.js';
import { discoverEmailsViaHunter } from '../src/email-discovery/hunter.adapter.js';
import { discoverEmailsViaApollo } from '../src/email-discovery/apollo.adapter.js';
import { classifyEmailType } from '../src/email-discovery/types.js';
import { signAccessToken } from '../src/lib/auth.js';
import { emailDiscoveryService } from '../src/services/email-discovery.service.js';

const mockContacts = new Map<string, Record<string, unknown>>();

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
              }
            : null
        ),
      },
      contact: {
        findFirst: vi.fn(
          async ({ where }: { where: { companyId: string; businessEmail: string } }) =>
            mockContacts.get(`${where.companyId}:${where.businessEmail}`) ?? null
        ),
        create: vi.fn(
          async ({
            data,
          }: {
            data: { companyId: string; businessEmail: string } & Record<string, unknown>;
          }) => {
            const key = `${data.companyId}:${data.businessEmail}`;
            const row = { id: `cnt_${mockContacts.size + 1}`, ...data };
            mockContacts.set(key, row);
            return row;
          }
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

describe('Business Email Discovery Module', () => {
  beforeEach(() => {
    mockContacts.clear();
  });

  it('classifies email types and never marks contact-page emails as VERIFIED', () => {
    expect(classifyEmailType('sales@acme.com')).toBe('SALES');
    expect(classifyEmailType('support@acme.com')).toBe('SUPPORT');
    expect(classifyEmailType('projects@acme.com')).toBe('BUSINESS');
    expect(classifyEmailType('info@acme.com')).toBe('GENERAL');
    expect(classifyEmailType('alice.smith@acme.com', 'CTO')).toBe('PROFESSIONAL');

    const html = `
      <footer>
        <a href="mailto:hello@acmestudio.io">Email us</a>
        <p>Sales: sales@acmestudio.io | Ignore: logo@2x.png</p>
      </footer>
    `;
    const extracted = extractEmailsFromHtml(html, 'https://acmestudio.io/contact', 'acmestudio.io');
    expect(extracted).toHaveLength(2);
    expect(extracted.every((e) => e.verificationStatus === 'PENDING')).toBe(true);
    expect(extracted[0]?.sourceUrl).toBe('https://acmestudio.io/contact');
  });

  it('enforces API key configuration for Hunter.io and Apollo.io', async () => {
    await expect(discoverEmailsViaHunter('acmestudio.io')).rejects.toThrow(/not configured/);
    await expect(discoverEmailsViaApollo('acmestudio.io')).rejects.toThrow(/not configured/);
  });

  it('stores multiple unique emails per company and skips duplicates', async () => {
    const res = await emailDiscoveryService.discoverForCompany(
      { companyId: 'cmp_1', provider: 'contact_page' },
      'usr_1',
      async () => [
        {
          email: 'hello@acmestudio.io',
          displayName: 'hello',
          emailType: 'GENERAL',
          verificationStatus: 'PENDING',
          sourceUrl: 'https://acmestudio.io/contact',
          providerCode: 'contact_page',
        },
        {
          email: 'sales@acmestudio.io',
          displayName: 'sales',
          emailType: 'SALES',
          verificationStatus: 'PENDING',
          sourceUrl: 'https://acmestudio.io/contact',
          providerCode: 'contact_page',
        },
        {
          email: 'sales@acmestudio.io',
          displayName: 'sales duplicate',
          emailType: 'SALES',
          verificationStatus: 'PENDING',
          sourceUrl: 'https://acmestudio.io/about',
          providerCode: 'contact_page',
        },
      ]
    );

    expect(res.foundCount).toBe(3);
    expect(res.createdCount).toBe(2);
    expect(res.duplicatesSkipped).toBe(1);
    expect(mockContacts.size).toBe(2);
  });

  it('exposes /api/email-discovery/providers endpoint', async () => {
    const token = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });

    const res = await request(app)
      .get('/api/email-discovery/providers')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
  });
});
