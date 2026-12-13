export type SearchCategory =
  | 'NO_WEBSITE'
  | 'OUTDATED_WEBSITE'
  | 'STARTUP_HIRING_DEVS'
  | 'HIRING_REACT'
  | 'HIRING_NEXTJS'
  | 'HIRING_NODEJS'
  | 'WEBSITE_REDESIGN'
  | 'CRM_ERP_SOFTWARE'
  | 'OUTSOURCING_DEV'
  | 'FREELANCE_WEB_DEV';

export interface SearchCategoryMeta {
  id: SearchCategory;
  label: string;
  defaultQuery: string;
}

export const SEARCH_CATEGORIES: SearchCategoryMeta[] = [
  {
    id: 'NO_WEBSITE',
    label: 'Companies without websites',
    defaultQuery: 'local business directory no website contact email',
  },
  {
    id: 'OUTDATED_WEBSITE',
    label: 'Businesses with outdated websites',
    defaultQuery: 'company website copyright 2018 OR 2019 powered by',
  },
  {
    id: 'STARTUP_HIRING_DEVS',
    label: 'Startups looking for developers',
    defaultQuery: 'startup "looking for developers" OR "hiring software engineer"',
  },
  {
    id: 'HIRING_REACT',
    label: 'Companies hiring React developers',
    defaultQuery: '"hiring React developer" OR "React.js engineer" remote',
  },
  {
    id: 'HIRING_NEXTJS',
    label: 'Companies hiring Next.js developers',
    defaultQuery: '"Next.js developer" hiring OR contract',
  },
  {
    id: 'HIRING_NODEJS',
    label: 'Companies hiring Node.js developers',
    defaultQuery: '"Node.js developer" OR "Express TypeScript" hiring',
  },
  {
    id: 'WEBSITE_REDESIGN',
    label: 'Businesses looking for website redesign',
    defaultQuery: '"website redesign" RFP OR "looking for web agency"',
  },
  {
    id: 'CRM_ERP_SOFTWARE',
    label: 'Businesses needing CRM and ERP software',
    defaultQuery: '"custom CRM" OR "ERP software" implementation partner',
  },
  {
    id: 'OUTSOURCING_DEV',
    label: 'Companies outsourcing software development',
    defaultQuery: '"software development outsourcing" OR "dedicated development team"',
  },
  {
    id: 'FREELANCE_WEB_DEV',
    label: 'Freelance web development opportunities',
    defaultQuery: '"freelance web developer" needed OR "contract web development"',
  },
];

export interface SearchProviderInfo {
  code: string;
  name: string;
  configured: boolean;
}

export interface SearchExecuteRequest {
  category: SearchCategory;
  keywords?: string;
  country?: string;
  city?: string;
  provider?: string;
  limit?: number;
}

export interface SearchResultDTO {
  id: string;
  providerCode: string;
  category: SearchCategory;
  title: string;
  snippet?: string | null;
  sourceUrl: string;
  domain?: string | null;
  country?: string | null;
  city?: string | null;
  createdAt: string;
}

export interface SearchHistoryItem {
  id: string;
  queryText: string;
  category?: SearchCategory | null;
  providerCode?: string | null;
  country?: string | null;
  city?: string | null;
  resultCount: number;
  executedAt: string;
}
