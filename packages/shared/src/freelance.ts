export type FreelanceCategory =
  | 'REACT_JS'
  | 'NEXT_JS'
  | 'NODE_JS'
  | 'MERN_STACK'
  | 'FULL_STACK'
  | 'WEBSITE_DEV'
  | 'WEBSITE_REDESIGN'
  | 'DATABASE_DEV'
  | 'ADMIN_DASHBOARD'
  | 'SAAS_APP';

export const FREELANCE_CATEGORIES: Array<{
  id: FreelanceCategory;
  label: string;  
  keywords: string[];
}> = [
  { id: 'REACT_JS', label: 'React.js development projects', keywords: ['react', 'reactjs', 'react.js'] },
  { id: 'NEXT_JS', label: 'Next.js development projects', keywords: ['next.js', 'nextjs'] },
  { id: 'NODE_JS', label: 'Node.js development projects', keywords: ['node.js', 'nodejs', 'express'] },
  { id: 'MERN_STACK', label: 'MERN stack projects', keywords: ['mern', 'mongodb', 'express', 'react', 'node'] },
  { id: 'FULL_STACK', label: 'Full-stack web application projects', keywords: ['full-stack', 'fullstack', 'typescript'] },
  { id: 'WEBSITE_DEV', label: 'Website development projects', keywords: ['website', 'web development', 'landing page'] },
  { id: 'WEBSITE_REDESIGN', label: 'Website redesign projects', keywords: ['redesign', 'revamp', 'modernize'] },
  { id: 'DATABASE_DEV', label: 'PostgreSQL and MongoDB development', keywords: ['postgresql', 'postgres', 'mongodb', 'prisma'] },
  { id: 'ADMIN_DASHBOARD', label: 'Admin dashboard development', keywords: ['admin dashboard', 'dashboard', 'internal tool'] },
  { id: 'SAAS_APP', label: 'SaaS application development', keywords: ['saas', 'multi-tenant', 'subscription'] },
];

export const DEFAULT_TECHNICAL_SKILLS = [
  'React',
  'Next.js',
  'Node.js',
  'Express.js',
  'TypeScript',
  'PostgreSQL',
  'MongoDB',
  'Tailwind CSS',
  'Prisma',
];

export interface FreelanceOpportunityDTO {
  id: string;
  category: FreelanceCategory;
  title: string;
  description: string;
  clientName?: string | null;
  projectUrl: string;
  requiredSkills: string[];
  matchedSkills: string[];
  matchScore: number;
  budget?: string | null;
  location?: string | null;
  publishedAt?: string | null;
  deadlineAt?: string | null;
  sourcePlatform: string;
  createdAt: string;
}
