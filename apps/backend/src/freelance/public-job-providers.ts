import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { AppError } from '../utils/app-error.js';
import { extractSkillsFromText } from './skill-matcher.js';

export interface RawFreelanceOpportunity {
  title: string;
  description: string;
  clientName?: string;
  projectUrl: string;
  requiredSkills: string[];
  budget?: string;
  location?: string;
  publishedAt?: Date;
  deadlineAt?: Date;
  sourcePlatform: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);
}

interface RemotiveResponse {
  jobs?: Array<{
    title?: string;
    description?: string;
    company_name?: string;
    url?: string;
    tags?: string[];
    salary?: string;
    candidate_required_location?: string;
    publication_date?: string;
  }>;
}

interface ArbeitnowResponse {
  data?: Array<{
    title?: string;
    description?: string;
    company_name?: string;
    url?: string;
    tags?: string[];
    location?: string;
    created_at?: number;
  }>;
}

export async function fetchFromRemotive(params: {
  search?: string;
  limit?: number;
}): Promise<RawFreelanceOpportunity[]> {
  checkProviderRateLimit('remotive', 15, 60_000);

  const url = new URL('https://remotive.com/api/remote-jobs');
  url.searchParams.set('category', 'software-dev');
  if (params.search) url.searchParams.set('search', params.search);
  url.searchParams.set('limit', String(Math.min(25, Math.max(1, params.limit ?? 15))));

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/json', 'User-Agent': 'ClientPilotAI/0.1' },
  });
  if (!res.ok) {
    throw AppError.serviceUnavailable(`Remotive public API returned HTTP ${res.status}`);
  }

  const body = (await res.json()) as RemotiveResponse;
  return (body.jobs ?? [])
    .filter((j) => Boolean(j.url && j.title))
    .map((j) => {
      const desc = stripHtml(j.description ?? '');
      return {
        title: j.title!,
        description: desc || j.title!,
        clientName: j.company_name,
        projectUrl: j.url!,
        requiredSkills: extractSkillsFromText(`${j.title} ${desc}`, j.tags ?? []),
        budget: j.salary || undefined,
        location: j.candidate_required_location || 'Remote',
        publishedAt: j.publication_date ? new Date(j.publication_date) : undefined,
        sourcePlatform: 'remotive',
      };
    });
}

export async function fetchFromArbeitnow(params: {
  limit?: number;
}): Promise<RawFreelanceOpportunity[]> {
  checkProviderRateLimit('arbeitnow', 15, 60_000);

  const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
    headers: { Accept: 'application/json', 'User-Agent': 'ClientPilotAI/0.1' },
  });
  if (!res.ok) {
    throw AppError.serviceUnavailable(`Arbeitnow public API returned HTTP ${res.status}`);
  }

  const body = (await res.json()) as ArbeitnowResponse;
  const limit = Math.min(25, Math.max(1, params.limit ?? 15));

  return (body.data ?? [])
    .filter((j) => Boolean(j.url && j.title))
    .slice(0, limit)
    .map((j) => {
      const desc = stripHtml(j.description ?? '');
      return {
        title: j.title!,
        description: desc || j.title!,
        clientName: j.company_name,
        projectUrl: j.url!,
        requiredSkills: extractSkillsFromText(`${j.title} ${desc}`, j.tags ?? []),
        location: j.location || 'Remote',
        publishedAt: j.created_at ? new Date(j.created_at * 1000) : undefined,
        sourcePlatform: 'arbeitnow',
      };
    });
}
