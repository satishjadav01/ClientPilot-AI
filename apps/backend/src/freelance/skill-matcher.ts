import crypto from 'node:crypto';
import type { FreelanceCategory } from '@clientpilot/shared';

const KNOWN_TECH_SKILLS = [
  'React',
  'Next.js',
  'Node.js',
  'Express.js',
  'TypeScript',
  'JavaScript',
  'PostgreSQL',
  'MongoDB',
  'Prisma',
  'Tailwind CSS',
  'GraphQL',
  'Docker',
  'AWS',
  'Python',
  'FastAPI',
  'REST API',
];

const CATEGORY_RULES: Array<{ category: FreelanceCategory; pattern: RegExp }> = [
  { category: 'NEXT_JS', pattern: /next\.?js/i },
  { category: 'MERN_STACK', pattern: /\bmern\b/i },
  { category: 'REACT_JS', pattern: /react\.?js|\breact\b/i },
  { category: 'NODE_JS', pattern: /node\.?js|\bexpress\b/i },
  { category: 'DATABASE_DEV', pattern: /postgres|postgresql|mongodb|prisma/i },
  { category: 'ADMIN_DASHBOARD', pattern: /admin dashboard|internal tool|admin panel/i },
  { category: 'SAAS_APP', pattern: /\bsaas\b|multi-tenant|subscription platform/i },
  { category: 'WEBSITE_REDESIGN', pattern: /redesign|revamp|modernize website/i },
  { category: 'FULL_STACK', pattern: /full[- ]?stack/i },
  { category: 'WEBSITE_DEV', pattern: /website|web development|landing page/i },
];

export function extractSkillsFromText(text: string, tags: string[] = []): string[] {
  const combined = `${text} ${tags.join(' ')}`.toLowerCase();
  const found = new Set<string>();

  for (const skill of KNOWN_TECH_SKILLS) {
    const escaped = skill.toLowerCase().replace('.', '\\.?');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(combined)) {
      found.add(skill);
    }
  }

  for (const tag of tags) {
    const trimmed = tag.trim();
    if (trimmed && trimmed.length <= 30) {
      found.add(trimmed);
    }
  }

  return Array.from(found).slice(0, 12);
}

export function classifyFreelanceCategory(
  text: string,
  fallback: FreelanceCategory = 'FULL_STACK'
): FreelanceCategory {
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(text)) {
      return rule.category;
    }
  }
  return fallback;
}

export function matchSkills(
  requiredSkills: string[],
  userSkills: string[]
): { matchedSkills: string[]; matchScore: number } {
  if (requiredSkills.length === 0 || userSkills.length === 0) {
    return { matchedSkills: [], matchScore: 0 };
  }

  const normalizedUser = new Set(userSkills.map((s) => s.trim().toLowerCase()));
  const matched = requiredSkills.filter((req) =>
    normalizedUser.has(req.trim().toLowerCase())
  );

  const ratio = matched.length / Math.max(1, Math.min(requiredSkills.length, 6));
  const matchScore = Math.min(100, Math.round(ratio * 100));

  return { matchedSkills: matched, matchScore };
}

export function computeOpportunityDedupeKey(projectUrl: string): string {
  const normalized = projectUrl.trim().replace(/\/+$/, '').toLowerCase();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}
