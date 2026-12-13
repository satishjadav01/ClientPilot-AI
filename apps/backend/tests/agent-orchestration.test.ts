import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAccessToken } from '../src/lib/auth.js';

const mockConfigs = new Map<string, Record<string, unknown>>();
const mockExecutions: Array<Record<string, unknown>> = [];
const mockQueueJobs: Array<Record<string, unknown>> = [];

vi.mock('../src/queues/agent.queue.js', () => ({
  agentOrchestrationQueue: {
    add: vi.fn(async (name: string, data: Record<string, unknown>) => {
      const job = { id: `job_${mockQueueJobs.length + 1}`, name, data };
      mockQueueJobs.push(job);
      return job;
    }),
  },
}));

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      agentConfig: {
        findMany: vi.fn(async () => Array.from(mockConfigs.values())),
        findUnique: vi.fn(async ({ where }: { where: { agentType: string } }) =>
          mockConfigs.get(where.agentType) ?? null
        ),
        upsert: vi.fn(async ({ where, update, create }: { where: { agentType: string }; update: Record<string, unknown>; create: Record<string, unknown> }) => {
          const existing = mockConfigs.get(where.agentType);
          const now = new Date();
          const row = existing
            ? { ...existing, ...update, updatedAt: now }
            : { id: `cfg_${mockConfigs.size + 1}`, ...create, createdAt: now, updatedAt: now };
          mockConfigs.set(where.agentType, row);
          return row;
        }),
      },
      company: {
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'cmp_1'
            ? {
                id: 'cmp_1',
                name: 'Acme Studio',
                domain: 'acmestudio.io',
                websiteUrl: 'https://acmestudio.io',
                industry: 'Technology',
                country: 'United States',
                description: 'Web studio',
                contacts: [],
                websiteAudits: [],
                technologies: [],
                detectedRequirements: [],
              }
            : null
        ),
      },
      agentExecution: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `exec_${mockExecutions.length + 1}`,
            startedAt: new Date(),
            completedAt: null,
            attempts: 1,
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            estimatedCostUsd: 0,
            ...data,
          };
          mockExecutions.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = mockExecutions.findIndex((e) => e.id === where.id);
          const updated = { ...mockExecutions[idx], ...data };
          mockExecutions[idx] = updated;
          return updated;
        }),
        findMany: vi.fn(async () => mockExecutions),
        count: vi.fn(async ({ where }: { where?: { status?: string | { in?: string[] } } } = {}) => {
          if (!where?.status) return mockExecutions.length;
          if (typeof where.status === 'string') {
            return mockExecutions.filter((e) => e.status === where.status).length;
          }
          return mockExecutions.filter((e) => where.status && typeof where.status === 'object' && where.status.in?.includes(String(e.status))).length;
        }),
        aggregate: vi.fn(async () => ({
          _sum: {
            totalTokens: mockExecutions.reduce((acc, e) => acc + Number(e.totalTokens ?? 0), 0),
            estimatedCostUsd: mockExecutions.reduce((acc, e) => acc + Number(e.estimatedCostUsd ?? 0), 0),
          },
        })),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('AI Agent Orchestration System', () => {
  const token = signAccessToken({
    id: 'usr_1',
    email: 'user@clientpilot.ai',
    role: 'USER',
  });

  beforeEach(() => {
    mockConfigs.clear();
    mockExecutions.length = 0;
    mockQueueJobs.length = 0;
  });

  it('lists all 8 specialized agents and enforces enable/disable controls', async () => {
    const listRes = await request(app)
      .get('/api/agents/configs')
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(8);

    const disableRes = await request(app)
      .patch('/api/agents/configs/DISCOVERY_AGENT')
      .set('Authorization', `Bearer ${token}`)
      .send({ enabled: false });

    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.enabled).toBe(false);

    const blockedExec = await request(app)
      .post('/api/agents/execute')
      .set('Authorization', `Bearer ${token}`)
      .send({ agentType: 'DISCOVERY_AGENT', companyId: 'cmp_1', mode: 'sync' });

    expect(blockedExec.status).toBe(400);
    expect(blockedExec.body.error).toMatch(/disabled/i);
  });

  it('blocks autonomous email sending or external commitment actions', async () => {
    const res = await request(app)
      .post('/api/agents/execute')
      .set('Authorization', `Bearer ${token}`)
      .send({
        agentType: 'REPORTING_AGENT',
        companyId: 'cmp_1',
        requestedAction: 'SEND_EMAIL',
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/cannot independently send emails/i);
  });

  it('executes agent via FastAPI with token/cost tracking and supports BullMQ queue dispatch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          agent_type: 'WEBSITE_AUDIT_AGENT',
          status: 'SUCCEEDED',
          output: {
            summary: 'Audit reviewed',
            uncertainty_notes: ['No Lighthouse score measured'],
            guardrails: { canSendEmails: false, canMakeExternalCommitments: false },
          },
          model_used: 'gpt-4o-mini',
          prompt_tokens: 120,
          completion_tokens: 80,
          total_tokens: 200,
          estimated_cost_usd: 0.000066,
          attempts: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const syncRes = await request(app)
      .post('/api/agents/execute')
      .set('Authorization', `Bearer ${token}`)
      .send({ agentType: 'WEBSITE_AUDIT_AGENT', companyId: 'cmp_1', mode: 'sync' });

    expect(syncRes.status).toBe(201);
    expect(syncRes.body.data.status).toBe('SUCCEEDED');
    expect(syncRes.body.data.totalTokens).toBe(200);
    expect(syncRes.body.data.estimatedCostUsd).toBe(0.000066);

    const queueRes = await request(app)
      .post('/api/agents/execute')
      .set('Authorization', `Bearer ${token}`)
      .send({ agentType: 'LEAD_QUALIFICATION_AGENT', companyId: 'cmp_1', mode: 'queue' });

    expect(queueRes.status).toBe(201);
    expect(queueRes.body.data.status).toBe('PENDING');
    expect(queueRes.body.data.queueJobId).toBe('job_1');
    expect(mockQueueJobs).toHaveLength(1);

    const statsRes = await request(app)
      .get('/api/agents/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalExecutions).toBe(2);
    expect(statsRes.body.data.totalTokens).toBe(200);

    fetchSpy.mockRestore();
  });
});
