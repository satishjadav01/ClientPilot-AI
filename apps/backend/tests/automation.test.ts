import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';
import { REGISTERED_WORKERS } from '../src/workers/automation.worker.js';

const mockJobs: Array<Record<string, unknown>> = [];
const mockLogs: Array<Record<string, unknown>> = [];
const mockRules: Array<Record<string, unknown>> = [];
const mockBullJobs = new Map<string, { id: string; remove: () => Promise<void> }>();

vi.mock('../src/queues/automation.queue.js', () => ({
  automationQueue: {
    add: vi.fn(async (_name: string, _data: Record<string, unknown>, opts?: { repeat?: { pattern: string } }) => {
      const id = `bull_${mockBullJobs.size + 1}`;
      mockBullJobs.set(id, {
        id,
        remove: vi.fn(async () => {
          mockBullJobs.delete(id);
        }),
      });
      return { id, repeatJobKey: opts?.repeat ? `rep_${id}` : undefined };
    }),
    getJob: vi.fn(async (id: string) => mockBullJobs.get(id) ?? null),
    removeRepeatableByKey: vi.fn(async () => true),
  },
  automationDlq: {
    add: vi.fn(async () => ({ id: 'dlq_1' })),
    getJobCounts: vi.fn(async () => ({ wait: 0, delayed: 0, completed: 0, failed: 0 })),
  },
}));

vi.mock('../src/lib/redis.js', () => ({
  redis: { status: 'ready', on: vi.fn(), connect: vi.fn(), ping: vi.fn(async () => 'PONG') },
  checkRedisConnection: vi.fn(async () => ({ ok: true, latencyMs: 2 })),
}));

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      automationJob: {
        findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
          if (where.dedupeKey) {
            return (
              mockJobs.find(
                (j) =>
                  j.dedupeKey === where.dedupeKey &&
                  (j.status === 'QUEUED' || j.status === 'RUNNING')
              ) ?? null
            );
          }
          if (where.completedAt) {
            return mockJobs.find((j) => j.completedAt) ?? null;
          }
          if (where.scheduledFor) {
            return mockJobs.find((j) => j.status === 'QUEUED' && j.scheduledFor) ?? null;
          }
          return null;
        }),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          mockJobs.find((j) => j.id === where.id) ?? null
        ),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: `ajob_${mockJobs.length + 1}`,
            attemptsMade: 0,
            startedAt: null,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          mockJobs.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = mockJobs.findIndex((j) => j.id === where.id);
          mockJobs[idx] = { ...mockJobs[idx], ...data };
          return mockJobs[idx];
        }),
        findMany: vi.fn(async () => mockJobs),
        count: vi.fn(async ({ where }: { where?: { status?: string } }) =>
          where?.status ? mockJobs.filter((j) => j.status === where.status).length : mockJobs.length
        ),
      },
      automationLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `alog_${mockLogs.length + 1}`, createdAt: new Date(), ...data };
          mockLogs.push(row);
          return row;
        }),
        findMany: vi.fn(async ({ where }: { where: { jobId: string } }) =>
          mockLogs.filter((l) => l.jobId === where.jobId)
        ),
      },
      automationRule: {
        findMany: vi.fn(async () => mockRules),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          mockRules.find((r) => r.id === where.id) ?? null
        ),
        findFirst: vi.fn(async () => mockRules.find((r) => r.enabled && r.nextRunAt) ?? null),
        upsert: vi.fn(async ({ where, update, create }: { where: { name: string }; update: Record<string, unknown>; create: Record<string, unknown> }) => {
          const idx = mockRules.findIndex((r) => r.name === where.name);
          const now = new Date();
          if (idx >= 0) {
            mockRules[idx] = { ...mockRules[idx], ...update, updatedAt: now };
            return mockRules[idx];
          }
          const row = { id: `arule_${mockRules.length + 1}`, lastRunAt: null, createdAt: now, updatedAt: now, ...create };
          mockRules.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = mockRules.findIndex((r) => r.id === where.id);
          mockRules[idx] = { ...mockRules[idx], ...data };
          return mockRules[idx];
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

describe('Background Job & Automation Engine', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockJobs.length = 0;
    mockLogs.length = 0;
    mockRules.length = 0;
    mockBullJobs.clear();
  });

  it('registers all 10 required worker types and exposes worker health', async () => {
    expect(REGISTERED_WORKERS).toEqual([
      'BUSINESS_DISCOVERY',
      'FREELANCE_DISCOVERY',
      'COMPANY_ENRICHMENT',
      'EMAIL_DISCOVERY',
      'PHONE_DISCOVERY',
      'CONTACT_VERIFICATION',
      'WEBSITE_ANALYSIS',
      'AI_RESEARCH',
      'LEAD_SCORING',
      'DAILY_REPORTS',
    ]);

    const healthRes = await request(app)
      .get('/api/automation/health')
      .set('Authorization', `Bearer ${token}`);

    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.redisOk).toBe(true);
    expect(healthRes.body.data.registeredWorkers).toHaveLength(10);
  });

  it('prevents duplicate execution, tracks logs, supports cancellation, and manages repeatable rules', async () => {
    const enqRes = await request(app)
      .post('/api/automation/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        workerType: 'WEBSITE_ANALYSIS',
        priority: 2,
        maxAttempts: 4,
        backoffDelayMs: 1500,
        delaySeconds: 60,
        dedupeKey: 'cmp_1:WEBSITE_ANALYSIS',
        payload: { companyId: 'cmp_1' },
      });

    expect(enqRes.status).toBe(201);
    const jobId = enqRes.body.data.id;

    // Duplicate check
    const dupRes = await request(app)
      .post('/api/automation/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        workerType: 'WEBSITE_ANALYSIS',
        dedupeKey: 'cmp_1:WEBSITE_ANALYSIS',
        payload: { companyId: 'cmp_1' },
      });

    expect(dupRes.status).toBe(409);

    // Repeatable rule
    const ruleRes = await request(app)
      .post('/api/automation/rules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Daily Summary',
        workerType: 'DAILY_REPORTS',
        cronExpression: '0 8 * * *',
        enabled: true,
      });

    expect(ruleRes.status).toBe(201);
    expect(ruleRes.body.data.enabled).toBe(true);

    // Stats
    const statsRes = await request(app)
      .get('/api/automation/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.pendingJobs).toBe(1);
    expect(statsRes.body.data.nextScheduledExecutionAt).toBeTruthy();

    // Cancel job
    const cancelRes = await request(app)
      .post(`/api/automation/jobs/${jobId}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');

    // Logs
    const logsRes = await request(app)
      .get(`/api/automation/jobs/${jobId}/logs`)
      .set('Authorization', `Bearer ${token}`);

    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.items.length).toBeGreaterThanOrEqual(2);
  });
});
