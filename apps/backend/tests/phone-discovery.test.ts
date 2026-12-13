import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';
import { discoverPhonesViaGooglePlaces } from '../src/phone-discovery/google-places-phone.adapter.js';
import {
  classifyPhoneContactType,
  parseAndFormatPhone,
} from '../src/phone-discovery/phone-parser.js';
import { extractPhonesFromHtml } from '../src/phone-discovery/website-phone-extractor.js';
import { phoneDiscoveryService } from '../src/services/phone-discovery.service.js';

const mockContacts = new Map<string, Record<string, unknown>>();
const mockLogs: Array<Record<string, unknown>> = [];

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
                country: 'United States',
                countryCode: 'US',
              }
            : null
        ),
      },
      contact: {
        findFirst: vi.fn(
          async ({ where }: { where: { companyId: string; workPhone: string } }) =>
            mockContacts.get(`${where.companyId}:${where.workPhone}`) ?? null
        ),
        create: vi.fn(
          async ({
            data,
          }: {
            data: { companyId: string; workPhone: string } & Record<string, unknown>;
          }) => {
            const key = `${data.companyId}:${data.workPhone}`;
            const row = { id: `cnt_${mockContacts.size + 1}`, ...data };
            mockContacts.set(key, row);
            return row;
          }
        ),
      },
      activityLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `act_${mockLogs.length + 1}`, ...data, createdAt: new Date() };
          mockLogs.push(row);
          return row;
        }),
        findMany: vi.fn(async () => mockLogs),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Business Phone Discovery Module', () => {
  beforeEach(() => {
    mockContacts.clear();
    mockLogs.length = 0;
  });

  it('parses international phone numbers, detects country codes, and formats E.164', () => {
    const us = parseAndFormatPhone('(415) 555-2671', 'US');
    expect(us).not.toBeNull();
    expect(us?.e164).toBe('+14155552671');
    expect(us?.countryCode).toBe('US');
    expect(us?.international).toBe('+1 415 555 2671');

    const de = parseAndFormatPhone('+49 30 901820');
    expect(de).not.toBeNull();
    expect(de?.countryCode).toBe('DE');
    expect(de?.e164).toBe('+4930901820');

    expect(parseAndFormatPhone('not-a-phone')).toBeNull();
    expect(classifyPhoneContactType('Sales inquiries: call us')).toBe('SALES');
  });

  it('extracts tel: links from HTML and marks them PENDING (unverified)', () => {
    const html = `
      <div>
        <p>Support Desk: <a href="tel:+14155552671">+1 (415) 555-2671</a></p>
      </div>
    `;
    const phones = extractPhonesFromHtml(html, 'https://acmestudio.io/contact', 'US');
    expect(phones).toHaveLength(1);
    expect(phones[0]?.e164).toBe('+14155552671');
    expect(phones[0]?.verificationStatus).toBe('PENDING');
    expect(phones[0]?.sourceUrl).toBe('https://acmestudio.io/contact');
  });

  it('enforces Google Places API key configuration', async () => {
    await expect(
      discoverPhonesViaGooglePlaces({
        companyName: 'Acme Studio',
        country: 'United States',
        countryCode: 'US',
      })
    ).rejects.toThrow(/not configured/);
  });

  it('deduplicates phone numbers per company and records contact history', async () => {
    const res = await phoneDiscoveryService.discoverForCompany(
      { companyId: 'cmp_1', provider: 'contact_page' },
      'usr_1',
      async () => [
        {
          e164: '+14155552671',
          international: '+1 415 555 2671',
          countryCode: 'US',
          contactType: 'SALES',
          verificationStatus: 'PENDING',
          sourceUrl: 'https://acmestudio.io/contact',
          providerCode: 'contact_page',
        },
        {
          e164: '+14155552671',
          international: '+1 415 555 2671',
          countryCode: 'US',
          contactType: 'SALES',
          verificationStatus: 'PENDING',
          sourceUrl: 'https://acmestudio.io/about',
          providerCode: 'contact_page',
        },
      ]
    );

    expect(res.foundCount).toBe(2);
    expect(res.createdCount).toBe(1);
    expect(res.duplicatesSkipped).toBe(1);
    expect(mockLogs).toHaveLength(1);
  });

  it('exposes /api/phone-discovery/providers and /history endpoints', async () => {
    const token = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });

    const [provRes, histRes] = await Promise.all([
      request(app).get('/api/phone-discovery/providers').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/phone-discovery/history').set('Authorization', `Bearer ${token}`),
    ]);

    expect(provRes.status).toBe(200);
    expect(provRes.body.data).toHaveLength(3);
    expect(histRes.status).toBe(200);
  });
});
