import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import {
  classifyFreelanceCategory,
  computeOpportunityDedupeKey,
  extractSkillsFromText,
  matchSkills,
} from '../src/freelance/skill-matcher.js';
import { signAccessToken } from '../src/lib/auth.js';
import { freelanceService } from '../src/services/freelance.service.js';

const mockProfiles = new Map<string, { id: string; userId: string; skills: string[]; preferredCategories: string[] }>();
const mockOpps = new Map<string, Record<string, unknown>>();

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      freelanceProfile: {
        findUnique: vi.fn(async ({ where }: { where: { userId: string } }) =>
          mockProfiles.get(where.userId) ?? null
        ),
        upsert: vi.fn(
          async ({
            where,
            create,
            update,
          }: {
            where: { userId: string };
            create: { userId: string; skills: string[]; preferredCategories: string[] };
            update: { skills: string[]; preferredCategories: string[] };
          }) => {
            const existing = mockProfiles.get(where.userId);
            const record = existing
              ? { ...existing, ...update }
              : { id: 'fp_1', ...create };
            mockProfiles.set(where.userId, record);
            return record;
          }
        ),
      },
      freelanceOpportunity: {
        createMany: vi.fn(async ({ data }: { data: Array<{ dedupeKey: string }> }) => {
          let count = 0;
          for (const row of data) {
            if (!mockOpps.has(row.dedupeKey)) {
              mockOpps.set(row.dedupeKey, {
                id: `opp_${mockOpps.size + 1}`,
                ...row,
                createdAt: new Date(),
              });
              count += 1;
            }
          }
          return { count };
        }),
        count: vi.fn(async () => mockOpps.size),
        findMany: vi.fn(async () => Array.from(mockOpps.values())),
      },
      activityLog: {
        create: vi.fn(async () => ({ id: 'act_1' })),
      },
    },
  };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Freelance Opportunity Discovery Engine', () => {
  beforeEach(() => {
    mockProfiles.clear();
    mockOpps.clear();
  });

  it('extracts skills, classifies categories, and scores skill matches', () => {
    const skills = extractSkillsFromText(
      'Build a Next.js SaaS admin dashboard with PostgreSQL and Prisma'
    );
    expect(skills).toContain('Next.js');
    expect(skills).toContain('PostgreSQL');
    expect(skills).toContain('Prisma');

    expect(classifyFreelanceCategory('Next.js SaaS platform')).toBe('NEXT_JS');
    expect(classifyFreelanceCategory('MERN stack developer needed')).toBe('MERN_STACK');

    const { matchedSkills, matchScore } = matchSkills(
      ['Next.js', 'PostgreSQL', 'Prisma'],
      ['React', 'Next.js', 'PostgreSQL', 'TypeScript']
    );
    expect(matchedSkills).toEqual(['Next.js', 'PostgreSQL']);
    expect(matchScore).toBeGreaterThan(50);

    expect(computeOpportunityDedupeKey('https://example.com/job/1/')).toBe(
      computeOpportunityDedupeKey('https://example.com/job/1')
    );
  });

  it('discovers, deduplicates, and matches opportunities against user skills', async () => {
    const result = await freelanceService.discover(
      'usr_1',
      { category: 'NEXT_JS', platform: 'remotive' },
      async () => [
        {
          title: 'Next.js + Node.js SaaS Dashboard',
          description: 'Need TypeScript & PostgreSQL engineer',
          clientName: 'SaaS Co',
          projectUrl: 'https://remotive.com/remote-jobs/101',
          requiredSkills: ['Next.js', 'Node.js', 'TypeScript', 'PostgreSQL'],
          budget: '$5,000',
          location: 'Remote',
          sourcePlatform: 'remotive',
        },
        {
          title: 'Duplicate Listing',
          description: 'Duplicate URL',
          projectUrl: 'https://remotive.com/remote-jobs/101/',
          requiredSkills: ['Next.js'],
          sourcePlatform: 'remotive',
        },
      ]
    );

    expect(result.fetchedCount).toBe(2);
    expect(result.insertedCount).toBe(1);
    expect(result.duplicatesSkipped).toBe(1);
    const saved = Array.from(mockOpps.values())[0]!;
    expect(saved.matchScore).toBeGreaterThan(0);
  });

  it('exposes /api/freelance/categories, /skills, and /opportunities endpoints', async () => {
    const token = signAccessToken({
      id: 'usr_1',
      email: 'user@clientpilot.ai',
      role: 'USER',
    });

    const catRes = await request(app)
      .get('/api/freelance/categories')
      .set('Authorization', `Bearer ${token}`);
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.categories).toHaveLength(10);

    const putSkills = await request(app)
      .put('/api/freelance/skills')
      .set('Authorization', `Bearer ${token}`)
      .send({ skills: ['React', 'Next.js', 'PostgreSQL'] });
    expect(putSkills.status).toBe(200);

    const listRes = await request(app)
      .get('/api/freelance/opportunities')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
  });
});
