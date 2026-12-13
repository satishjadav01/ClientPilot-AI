export interface OverviewKpis {
  totalDiscoveredLeads: number;
  newLeadsToday: number;
  qualifiedLeads: number;
  availableBusinessEmails: number;
  verifiedEmails: number;
  availablePhoneNumbers: number;
  companiesAnalyzed: number;
  activeDiscoveryJobs: number;
}

export interface ChartPoint {
  label: string;
  count: number;
}

export interface DistributionEntry {
  label: string;
  count: number;
  percentage: number;
}

export interface RecentLeadSummary {
  id: string;
  companyName: string;
  domain: string;
  industry: string;
  country: string;
  city?: string | null;
  email?: string | null;
  score?: number | null;
  status: string;
  createdAt: string;
}

export interface OverviewMetricsResponse {
  kpis: OverviewKpis;
  discoveryChart: ChartPoint[];
  countryDistribution: DistributionEntry[];
  industryDistribution: DistributionEntry[];
  recentLeads: RecentLeadSummary[];
}

export interface CreateDiscoveryJobPayload {
  title: string;
  targetCountries: string[];
  targetCities?: string[];
  targetIndustries: string[];
  keywords?: string[];
  minEmployees?: number;
  maxEmployees?: number;
}

export interface DiscoveryJobItem {
  id: string;
  status: string;
  totalFound: number;
  totalCreated: number;
  totalDuplicates: number;
  errorMessage?: string | null;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  requirement?: {
    title: string;
    targetCountries: string[];
    targetIndustries: string[];
  } | null;
}

export interface CompanyListItem {
  id: string;
  name: string;
  domain: string;
  websiteUrl: string;
  industry: string;
  businessCategory: BusinessCategory;
  country: string;
  countryCode?: string | null;
  state?: string | null;
  city?: string | null;
  employeeRange?: string | null;
  description?: string | null;
  publicEmail?: string | null;
  publicPhone?: string | null;
  linkedinUrl?: string | null;
  socialLinks?: Record<string, string> | null;
  developmentOpportunities?: string[];
  sourceUrl?: string | null;
  providerCode?: string | null;
  discoveredAt: string;
  createdAt: string;
  _count?: {
    leads: number;
    contacts: number;
    websiteAudits: number;
  };
}

export type BusinessCategory =
  | 'SMALL_BUSINESS'
  | 'MEDIUM_BUSINESS'
  | 'STARTUP'
  | 'DIGITAL_AGENCY'
  | 'ECOMMERCE'
  | 'HEALTHCARE'
  | 'EDUCATION'
  | 'REAL_ESTATE'
  | 'RESTAURANT_HOSPITALITY'
  | 'TECHNOLOGY';

export type ClientLabel = 'POTENTIAL_CLIENT' | 'CONFIRMED_NEED';

export const BUSINESS_CATEGORIES: Array<{ id: BusinessCategory; label: string }> = [
  { id: 'SMALL_BUSINESS', label: 'Small businesses' },
  { id: 'MEDIUM_BUSINESS', label: 'Medium-sized businesses' },
  { id: 'STARTUP', label: 'Startups' },
  { id: 'DIGITAL_AGENCY', label: 'Digital agencies' },
  { id: 'ECOMMERCE', label: 'Ecommerce companies' },
  { id: 'HEALTHCARE', label: 'Healthcare businesses' },
  { id: 'EDUCATION', label: 'Educational institutions' },
  { id: 'REAL_ESTATE', label: 'Real estate companies' },
  { id: 'RESTAURANT_HOSPITALITY', label: 'Restaurants and hospitality' },
  { id: 'TECHNOLOGY', label: 'Technology companies' },
];

export interface SearchKeywordDTO {
  id: string;
  keyword: string;
  businessCategory?: BusinessCategory | null;
  country?: string | null;
  city?: string | null;
  industry?: string | null;
  isActive: boolean;
  createdAt: string;
}

export type TechnologyConfidence = 'HIGH' | 'MEDIUM' | 'LOW';

export interface DetectedTechnologyDTO {
  id?: string;
  name: string;
  category: string;
  source: string;
  confidence: TechnologyConfidence | string;
  confidenceScore: number;
  indicatorOnly: boolean;
  note?: string | null;
  detectedAt: string;
}

export interface CompanyDetailDTO extends CompanyListItem {
  subIndustry?: string | null;
  leads: Array<{
    id: string;
    status: string;
    clientLabel: ClientLabel;
    evidenceSummary?: string | null;
    notes?: string | null;
    source?: { name: string; code: string } | null;
    createdAt: string;
  }>;
  contacts: Array<{
    id: string;
    displayName: string;
    jobTitle?: string | null;
    businessEmail?: string | null;
    workPhone?: string | null;
    phoneCountryCode?: string | null;
    phoneFormatted?: string | null;
    emailType?: EmailType;
    sourceUrl?: string | null;
    providerCode?: string | null;
    verificationStatus: string;
    verificationSource?: string | null;
    verifiedAt?: string | null;
    discoveredAt?: string;
  }>;
  websiteAudits: Array<{
    id: string;
    url: string;
    httpStatus?: number | null;
    sslValid: boolean;
    mobileFriendly?: boolean;
    seoScore?: number | null;
    techStack?: string[] | null;
    auditedAt: string;
  }>;
  leadScores?: Array<{
    id: string;
    overallScore: number;
    icpFitScore: number;
    intentScore: number;
    contactabilityScore: number;
    rationale?: string | null;
    scoredByModel?: string | null;
    scoredAt: string;
  }>;
  technologies?: DetectedTechnologyDTO[];
}

export type EmailType = 'GENERAL' | 'SALES' | 'SUPPORT' | 'BUSINESS' | 'PROFESSIONAL';

export type ContactVerificationStatus =
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'INVALID'
  | 'RISKY'
  | 'UNKNOWN'
  | 'PENDING'
  | 'PROVIDER_SUPPLIED'
  | 'UNREACHABLE';

export interface ContactVerificationDTO {
  id: string;
  contactId: string;
  targetType: 'EMAIL' | 'PHONE' | string;
  targetValue?: string | null;
  status: ContactVerificationStatus;
  method: string;
  source: string;
  syntaxValid: boolean;
  domainValid: boolean;
  mxValid: boolean;
  smtpValid: boolean;
  disposable: boolean;
  roleBased: boolean;
  phoneFormatValid: boolean;
  phoneCountryValid: boolean;
  phoneCountryCode?: string | null;
  providerVerified: boolean;
  attempts: number;
  reason?: string | null;
  checkedAt: string;
}

export interface VerificationStatsResponse {
  totalContacts: number;
  byStatus: {
    VERIFIED: number;
    UNVERIFIED: number;
    INVALID: number;
    RISKY: number;
    UNKNOWN: number;
  };
  verificationRate: number;
  emailChecks: {
    total: number;
    mxValid: number;
    disposable: number;
    roleBased: number;
  };
  phoneChecks: {
    total: number;
    formatValid: number;
    countryValid: number;
  };
  sources: Array<{ source: string; count: number }>;
  disclaimers: {
    smtp: string;
    phone: string;
  };
}

export interface ContactDashboardMetrics {
  totalDiscoveredEmails: number;
  verifiedBusinessEmails: number;
  unverifiedEmails: number;
  invalidEmails: number;
  totalDiscoveredPhones: number;
  verifiedPhoneRecords: number;
  companiesWithContacts: number;
  companiesWithoutContacts: number;
}

export interface ContactDetailDTO extends ContactListItem {
  department?: string | null;
  linkedinUrl?: string | null;
  isPrimary?: boolean;
  verifications: ContactVerificationDTO[];
}

export type WebsiteAuditStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'BLOCKED';

export interface WebsiteAuditIssue {
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  category: string;
  title: string;
  description: string;
}

export interface WebsiteAuditOpportunity {
  category: string;
  title: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  recommendation: string;
}

export interface WebsiteAuditItemDTO {
  id: string;
  companyId: string;
  url: string;
  status: WebsiteAuditStatus;
  httpStatus?: number | null;
  sslValid: boolean;
  mobileFriendly: boolean;
  loadTimeMs?: number | null;
  techStack?: string[] | null;
  seoScore?: number | null;
  findings?: Record<string, unknown> | null;
  issues?: WebsiteAuditIssue[] | null;
  opportunities?: WebsiteAuditOpportunity[] | null;
  screenshotBase64?: string | null;
  errorMessage?: string | null;
  auditedAt: string;
  company?: {
    id: string;
    name: string;
    domain: string;
  };
}

export interface WebsiteAnalysisStatsDTO {
  totalAudits: number;
  completedAudits: number;
  failedAudits: number;
  blockedAudits: number;
  averageSeoScore: number;
  mobileFriendlyCount: number;
  sslValidCount: number;
}

export interface ContactListItem {
  id: string;
  displayName: string;
  jobTitle?: string | null;
  businessEmail?: string | null;
  workPhone?: string | null;
  phoneCountryCode?: string | null;
  phoneFormatted?: string | null;
  emailType?: EmailType;
  sourceUrl?: string | null;
  providerCode?: string | null;
  verificationStatus: string;
  verificationSource?: string | null;
  verifiedAt?: string | null;
  discoveredAt?: string;
  createdAt: string;
  company: {
    id: string;
    name: string;
    domain: string;
    websiteUrl?: string | null;
    country?: string | null;
    countryCode?: string | null;
  };
}
