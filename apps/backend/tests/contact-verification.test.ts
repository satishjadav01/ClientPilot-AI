import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { verifyEmailAddress } from '../src/contact-verification/email-verifier.js';
import { verifyPhoneNumber } from '../src/contact-verification/phone-verifier.js';
import { RetryableVerificationError } from '../src/contact-verification/retry.js';
import { signAccessToken } from '../src/lib/auth.js';
import { contactVerificationService } from '../src/services/contact-verification.service.js';

interface MockContactRow {
  id: string;
  companyId: string;
  displayName: string;
  businessEmail: string | null;
  workPhone: string | null;
  phoneCountryCode: string | null;
  phoneFormatted: string | null;
  verificationStatus: string;
  verificationSource: string | null;
  verifiedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  company: { id: string; name: string; domain: string; countryCode: string | null };
  verifications: Array<Record<string, unknown>>;
}

const mockContacts = new Map<string, MockContactRow>();
const mockVerifications: Array<Record<string, unknown> & { id: string; contactId: string; checkedAt: Date }> = [];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      contact: {
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) => {
          const row = mockContacts.get(where.id);
          if (!row || row.deletedAt) return null;
          return {
            ...row,
            verifications: mockVerifications
              .filter((v) => v.contactId === row.id)
              .sort((a, b) => b.checkedAt.getTime() - a.checkedAt.getTime()),
          };
        }),
        findMany: vi.fn(async ({ where }: { where?: { id?: { in?: string[] }; verificationStatus?: { in?: string[] } } }) => {
          let rows = Array.from(mockContacts.values()).filter((c) => !c.deletedAt);
          if (where?.id?.in) {
            rows = rows.filter((c) => where.id!.in!.includes(c.id));
          }
          if (where?.verificationStatus?.in) {
            rows = rows.filter((c) => where.verificationStatus!.in!.includes(c.verificationStatus));
          }
          return rows.map((r) => ({ id: r.id }));
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const existing = mockContacts.get(where.id);
          if (!existing) throw new Error('Not found');
          const updated = { ...existing, ...data };
          mockContacts.set(where.id, updated);
          return updated;
        }),
        groupBy: vi.fn(async () => {
          const counts = new Map<string, number>();
          for (const c of mockContacts.values()) {
            if (c.deletedAt) continue;
            counts.set(c.verificationStatus, (counts.get(c.verificationStatus) ?? 0) + 1);
          }
          return Array.from(counts.entries()).map(([verificationStatus, count]) => ({
            verificationStatus,
            _count: { _all: count },
          }));
        }),
      },
      contactVerification: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `ver_${mockVerifications.length + 1}`,
            checkedAt: (data.checkedAt as Date) ?? new Date(),
            ...data,
          } as Record<string, unknown> & { id: string; contactId: string; checkedAt: Date };
          mockVerifications.push(row);
          return row;
        }),
        count: vi.fn(async ({ where }: { where?: Record<string, unknown> }) => {
          return mockVerifications.filter((v) => {
            if (where?.targetType && v.targetType !== where.targetType) return false;
            if (where?.mxValid !== undefined && v.mxValid !== where.mxValid) return false;
            if (where?.disposable !== undefined && v.disposable !== where.disposable) return false;
            if (where?.roleBased !== undefined && v.roleBased !== where.roleBased) return false;
            if (where?.phoneFormatValid !== undefined && v.phoneFormatValid !== where.phoneFormatValid) return false;
            if (where?.phoneCountryValid !== undefined && v.phoneCountryValid !== where.phoneCountryValid) return false;
            return true;
          }).length;
        }),
        groupBy: vi.fn(async () => {
          const counts = new Map<string, number>();
          for (const v of mockVerifications) {
            const source = String(v.source ?? 'local');
            counts.set(source, (counts.get(source) ?? 0) + 1);
          }
          return Array.from(counts.entries()).map(([source, count]) => ({
            source,
            _count: { _all: count },
          }));
        }),
        findMany: vi.fn(async () =>
          mockVerifications.map((v) => ({
            ...v,
            contact: {
              id: v.contactId,
              displayName: mockContacts.get(v.contactId)?.displayName ?? 'Unknown',
              businessEmail: mockContacts.get(v.contactId)?.businessEmail ?? null,
              workPhone: mockContacts.get(v.contactId)?.workPhone ?? null,
            },
          }))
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

describe('Contact Verification Engine', () => {
  beforeEach(() => {
    mockContacts.clear();
    mockVerifications.length = 0;

    mockContacts.set('cnt_1', {
      id: 'cnt_1',
      companyId: 'cmp_1',
      displayName: 'Alice Founder',
      businessEmail: 'alice@acme.io',
      workPhone: '+14155552671',
      phoneCountryCode: 'US',
      phoneFormatted: null,
      verificationStatus: 'UNVERIFIED',
      verificationSource: null,
      verifiedAt: null,
      deletedAt: null,
      createdAt: new Date(),
      company: { id: 'cmp_1', name: 'Acme', domain: 'acme.io', countryCode: 'US' },
      verifications: [],
    });

    mockContacts.set('cnt_2', {
      id: 'cnt_2',
      companyId: 'cmp_1',
      displayName: 'Disposable User',
      businessEmail: 'temp@mailinator.com',
      workPhone: null,
      phoneCountryCode: null,
      phoneFormatted: null,
      verificationStatus: 'UNVERIFIED',
      verificationSource: null,
      verifiedAt: null,
      deletedAt: null,
      createdAt: new Date(),
      company: { id: 'cmp_1', name: 'Acme', domain: 'acme.io', countryCode: 'US' },
      verifications: [],
    });
  });

  it('validates email syntax, domain, disposable, role-based, and MX records with retry', async () => {
    const invalidSyntax = await verifyEmailAddress('not-an-email');
    expect(invalidSyntax.status).toBe('INVALID');
    expect(invalidSyntax.syntaxValid).toBe(false);

    const invalidDomain = await verifyEmailAddress('alice@localhost');
    expect(invalidDomain.status).toBe('INVALID');
    expect(invalidDomain.domainValid).toBe(false);

    const disposable = await verifyEmailAddress('user@mailinator.com');
    expect(disposable.status).toBe('RISKY');
    expect(disposable.disposable).toBe(true);

    const roleBased = await verifyEmailAddress('sales@acme.io', {
      mxResolver: async () => [{ exchange: 'mx1.acme.io', priority: 10 }],
      providerAdapter: null,
    });
    expect(roleBased.status).toBe('RISKY');
    expect(roleBased.roleBased).toBe(true);
    expect(roleBased.mxValid).toBe(true);

    let mxAttempts = 0;
    const retriedValid = await verifyEmailAddress('alice@acme.io', {
      mxResolver: async () => {
        mxAttempts += 1;
        if (mxAttempts === 1) {
          throw Object.assign(new Error('DNS timeout'), { code: 'EAI_AGAIN' });
        }
        return [{ exchange: 'mx1.acme.io', priority: 10 }];
      },
      providerAdapter: null,
      baseDelayMs: 0,
    });
    expect(retriedValid.status).toBe('VERIFIED');
    expect(retriedValid.attempts).toBe(2);
    expect(retriedValid.disclaimer).toMatch(/do not guarantee email deliverability/i);
  });

  it('supports provider email verification API with retry handling', async () => {
    let calls = 0;
    const res = await verifyEmailAddress('alice@acme.io', {
      mxResolver: async () => [{ exchange: 'mx1.acme.io', priority: 10 }],
      providerAdapter: {
        name: 'mock_provider',
        async verify() {
          calls += 1;
          if (calls === 1) {
            throw new RetryableVerificationError('Rate limited', 429);
          }
          return {
            status: 'VERIFIED',
            smtpValid: true,
            source: 'mock_provider',
            reason: 'Provider verified mailbox',
          };
        },
      },
      baseDelayMs: 0,
    });

    expect(res.status).toBe('VERIFIED');
    expect(res.source).toBe('mock_provider');
    expect(res.providerVerified).toBe(true);
    expect(res.attempts).toBe(2);
  });

  it('validates international phone format, country code, and provider verification', async () => {
    const invalidPhone = await verifyPhoneNumber('12345');
    expect(invalidPhone.status).toBe('INVALID');
    expect(invalidPhone.phoneFormatValid).toBe(false);

    const validPhone = await verifyPhoneNumber('+1 415 555 2671', {
      expectedCountryCode: 'US',
      providerAdapter: null,
    });
    expect(validPhone.status).toBe('VERIFIED');
    expect(validPhone.e164).toBe('+14155552671');
    expect(validPhone.countryCode).toBe('US');
    expect(validPhone.phoneCountryValid).toBe(true);
    expect(validPhone.disclaimer).toMatch(/do not prove number ownership/i);

    const mismatch = await verifyPhoneNumber('+44 20 7946 0958', {
      expectedCountryCode: 'US',
      providerAdapter: null,
    });
    expect(mismatch.status).toBe('RISKY');
    expect(mismatch.phoneCountryValid).toBe(false);
  });

  it('stores source & timestamp and avoids repeated unnecessary verification requests', async () => {
    const first = await contactVerificationService.verifyContact('cnt_1', {
      mxResolver: async () => [{ exchange: 'mx1.acme.io', priority: 10 }],
      emailProvider: null,
      phoneProvider: null,
    });

    expect(first.skipped).toBe(false);
    expect(first.status).toBe('VERIFIED');
    expect(first.source).toBe('dns_mx+libphonenumber');
    expect(first.verifiedAt).toBeTruthy();
    expect(mockVerifications).toHaveLength(2);

    const second = await contactVerificationService.verifyContact('cnt_1', {
      mxResolver: async () => [{ exchange: 'mx1.acme.io', priority: 10 }],
      emailProvider: null,
      phoneProvider: null,
    });

    expect(second.skipped).toBe(true);
    expect(second.reason).toBe('RECENTLY_VERIFIED');
    expect(mockVerifications).toHaveLength(2);
  });

  it('supports bulk verification and verification statistics via service and REST API', async () => {
    const bulk = await contactVerificationService.verifyBulk(
      { contactIds: ['cnt_1', 'cnt_2', 'cnt_1'] },
      {
        mxResolver: async () => [{ exchange: 'mx1.acme.io', priority: 10 }],
        emailProvider: null,
        phoneProvider: null,
      }
    );

    expect(bulk.requestedCount).toBe(2);
    expect(bulk.processedCount).toBe(2);
    expect(bulk.statusCounts.VERIFIED).toBe(1);
    expect(bulk.statusCounts.RISKY).toBe(1);

    const token = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });

    const statsRes = await request(app)
      .get('/api/contact-verification/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalContacts).toBe(2);
    expect(statsRes.body.data.byStatus.VERIFIED).toBe(1);
    expect(statsRes.body.data.byStatus.RISKY).toBe(1);
    expect(statsRes.body.data.disclaimers.smtp).toMatch(/do not guarantee/i);
    expect(statsRes.body.data.disclaimers.phone).toMatch(/do not prove/i);
  });
});
