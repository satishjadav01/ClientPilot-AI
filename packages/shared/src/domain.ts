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

export type DevelopmentRequirementCategory =
  | 'NEW_WEBSITE'
  | 'WEBSITE_REDESIGN'
  | 'ECOMMERCE_DEVELOPMENT'
  | 'CRM_DEVELOPMENT'
  | 'ERP_DEVELOPMENT'
  | 'SAAS_DEVELOPMENT'
  | 'ADMIN_DASHBOARD'
  | 'API_INTEGRATION'
  | 'MOBILE_RESPONSIVE_IMPROVEMENTS'
  | 'WEBSITE_PERFORMANCE_IMPROVEMENTS'
  | 'DATABASE_DRIVEN_APPLICATIONS'
  | 'AUTOMATION_SYSTEMS';

export interface DetectedRequirementDTO {
  id?: string;
  companyId?: string;
  category: DevelopmentRequirementCategory | string;
  title: string;
  observedFacts: string[];
  evidenceSummary: string;
  sourceUrl: string;
  potentialService: string;
  confidenceScore: number;
  hypothesisReason: string;
  detectedByModel?: string;
  detectedAt: string;
}

export const USER_DEVELOPMENT_SKILLS = [
  'HTML',
  'CSS',
  'JavaScript',
  'React.js',
  'Next.js',
  'Node.js',
  'Python',
  'PostgreSQL',
  'MongoDB',
] as const;

export interface SkillAlignmentItem {
  requirement: string;
  matchedSkills: string[];
  serviceOffered: string;
  fitLevel: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface CompanyResearchDTO {
  id: string;
  companyId: string;
  companySummary: string;
  businessModel: string;
  industry: string;
  productsAndServices: string[];
  targetCustomers: string[];
  technologySignals: string[];
  advertisedProjects: string[];
  hiringSignals: string[];
  businessOpportunities: string[];
  softwareRequirements: string[];
  relevantServices: string[];
  skillAlignment: SkillAlignmentItem[];
  skillMatchScore: number;
  evidenceUrls: string[];
  researchConfidence: number;
  uncertaintyNotes: string[];
  modelUsed?: string | null;
  totalTokens: number;
  estimatedCostUsd: number;
  researchedAt: string;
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
  detectedRequirements?: DetectedRequirementDTO[];
  researchReports?: CompanyResearchDTO[];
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
  recentTrend?: Array<{ label: string; count: number; avgSeo: number }>;
  seoDistribution?: Array<{ label: string; count: number }>;
}

export interface StructuredAuditReportDTO {
  auditId: string;
  companyId: string;
  companyName: string;
  url: string;
  auditedAt: string;
  status: WebsiteAuditStatus | string;
  citedUrls: string[];
  lighthouseMeasured: boolean;
  lighthouseScores?: {
    performance?: number | null;
    accessibility?: number | null;
    seo?: number | null;
    bestPractices?: number | null;
  } | null;
  performanceDisclaimer: string;
  sections: {
    websiteOverview: Record<string, unknown>;
    designObservations: Record<string, unknown>;
    mobileResponsiveness: Record<string, unknown>;
    performanceObservations: Record<string, unknown>;
    seoObservations: Record<string, unknown>;
    accessibilityObservations: Record<string, unknown>;
    technologyDetection: DetectedTechnologyDTO[];
    missingFunctionality: string[];
    potentialDevelopmentOpportunities: WebsiteAuditOpportunity[];
    suggestedImprovements: Array<{ priority: string; title: string; recommendation: string }>;
  };
}

export interface AuditComparisonDTO {
  baseAudit: {
    id: string;
    url: string;
    auditedAt: string;
    status: string;
    seoScore: number | null;
    loadTimeMs: number | null;
    mobileFriendly: boolean;
    sslValid: boolean;
  };
  targetAudit: {
    id: string;
    url: string;
    auditedAt: string;
    status: string;
    seoScore: number | null;
    loadTimeMs: number | null;
    mobileFriendly: boolean;
    sslValid: boolean;
  };
  deltas: {
    seoScoreDelta: number | null;
    loadTimeMsDelta: number | null;
    mobileFriendlyChanged: boolean;
    sslValidChanged: boolean;
  };
  resolvedIssues: WebsiteAuditIssue[];
  newIssues: WebsiteAuditIssue[];
  addedTechnologies: string[];
  removedTechnologies: string[];
}

export type SpecializedAgentType =
  | 'DISCOVERY_AGENT'
  | 'BUSINESS_RESEARCH_AGENT'
  | 'WEBSITE_AUDIT_AGENT'
  | 'CONTACT_FINDER_AGENT'
  | 'CONTACT_VERIFICATION_AGENT'
  | 'REQUIREMENT_DETECTION_AGENT'
  | 'LEAD_QUALIFICATION_AGENT'
  | 'REPORTING_AGENT';

export interface AgentConfigDTO {
  id?: string;
  agentType: SpecializedAgentType;
  displayName: string;
  description: string;
  enabled: boolean;
  model: string;
  temperature: number;
  maxTokens: number;
  maxRetries: number;
  systemPrompt: string;
  forbiddenActions: string[];
  updatedAt?: string;
}

export interface AgentExecutionDTO {
  id: string;
  agentType?: string | null;
  agentName: string;
  taskType: string;
  companyId?: string | null;
  leadId?: string | null;
  queueJobId?: string | null;
  status: string;
  attempts: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  modelUsed?: string | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  inputSummary?: Record<string, unknown> | null;
  outputSummary?: Record<string, unknown> | null;
  startedAt: string;
  completedAt?: string | null;
}

export interface AgentOrchestrationStatsDTO {
  totalExecutions: number;
  succeededExecutions: number;
  failedExecutions: number;
  runningExecutions: number;
  totalTokens: number;
  totalEstimatedCostUsd: number;
  enabledAgents: number;
  totalAgents: number;
}

export type LeadPriorityCategory =
  | 'HIGH_PRIORITY'
  | 'MEDIUM_PRIORITY'
  | 'LOW_PRIORITY'
  | 'RESEARCH_REQUIRED';

export interface LeadScoringWeightsDTO {
  relevantDevelopmentRequirement: number;
  activeProjectOrHiring: number;
  businessAndServiceFit: number;
  validOfficialWebsite: number;
  verifiedBusinessEmail: number;
  availableBusinessPhone: number;
  recentOpportunitySignal: number;
}

export interface LeadScoreFactorBreakdown {
  key: keyof LeadScoringWeightsDTO;
  label: string;
  maxPoints: number;
  earnedPoints: number;
  satisfied: boolean;
  explanation: string;
}

export interface LeadScoreItemDTO {
  id: string;
  leadId: string;
  companyId: string;
  companyName: string;
  domain: string;
  industry: string;
  country: string;
  overallScore: number;
  priorityCategory: LeadPriorityCategory;
  priorityLabel: string;
  breakdown: LeadScoreFactorBreakdown[];
  weightsUsed: LeadScoringWeightsDTO;
  rationale: string;
  qualityDisclaimer: string;
  scoredAt: string;
}

export interface LeadScoreHistoryDTO {
  id: string;
  leadId: string;
  overallScore: number;
  priorityCategory: LeadPriorityCategory;
  breakdown: LeadScoreFactorBreakdown[];
  weightsUsed: LeadScoringWeightsDTO;
  rationale: string;
  scoredAt: string;
}

export const USER_OFFERED_SERVICES = [
  'Business website development',
  'Website redesign',
  'React and Next.js applications',
  'Node.js backend development',
  'REST API development',
  'CRM and admin dashboards',
  'E-commerce applications',
  'Database-driven software',
  'SaaS MVP development',
] as const;

export type ProjectComplexity = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ClientRecommendationDTO {
  id: string;
  companyId: string;
  leadId?: string | null;
  whyPotentialClient: string;
  potentialProblem: string;
  recommendedService: string;
  proposedTechnicalSolution: string;
  estimatedComplexity: ProjectComplexity | string;
  relevantSkills: string[];
  supportingEvidence: string[];
  evidenceUrls: string[];
  suggestedFirstContactApproach: string;
  modelUsed?: string | null;
  generatedAt: string;
}

export interface LeadDetailDTO {
  id: string;
  status: string;
  clientLabel: ClientLabel;
  evidenceSummary?: string | null;
  sourceType: string;
  country: string;
  city?: string | null;
  industry: string;
  notes?: string | null;
  createdAt: string;
  company: {
    id: string;
    name: string;
    domain: string;
    websiteUrl: string;
    industry: string;
    country: string;
  };
  contacts: Array<{
    id: string;
    displayName: string;
    jobTitle?: string | null;
    businessEmail?: string | null;
    workPhone?: string | null;
    verificationStatus: string;
  }>;
  leadScores: Array<{
    id: string;
    overallScore: number;
    priorityCategory?: string;
    rationale?: string | null;
    scoredAt: string;
  }>;
  recommendations: ClientRecommendationDTO[];
}

export type AutomationWorkerType =
  | 'BUSINESS_DISCOVERY'
  | 'FREELANCE_DISCOVERY'
  | 'COMPANY_ENRICHMENT'
  | 'EMAIL_DISCOVERY'
  | 'PHONE_DISCOVERY'
  | 'CONTACT_VERIFICATION'
  | 'WEBSITE_ANALYSIS'
  | 'AI_RESEARCH'
  | 'LEAD_SCORING'
  | 'DAILY_REPORTS';

export interface AutomationJobDTO {
  id: string;
  workerType: AutomationWorkerType | string;
  status: string;
  priority: number;
  maxAttempts: number;
  attemptsMade: number;
  backoffDelayMs: number;
  dedupeKey?: string | null;
  queueJobId?: string | null;
  payload?: Record<string, unknown> | null;
  result?: Record<string, unknown> | null;
  errorMessage?: string | null;
  scheduledFor?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

export interface AutomationRuleDTO {
  id: string;
  name: string;
  workerType: AutomationWorkerType | string;
  cronExpression: string;
  enabled: boolean;
  priority: number;
  maxAttempts: number;
  backoffDelayMs: number;
  lastRunAt?: string | null;
  nextRunAt?: string | null;
}

export interface AutomationDashboardStatsDTO {
  activeJobs: number;
  completedJobs: number;
  failedJobs: number;
  pendingJobs: number;
  lastExecutionAt: string | null;
  nextScheduledExecutionAt: string | null;
  dlqCount: number;
}

export interface WorkerHealthDTO {
  redisOk: boolean;
  redisLatencyMs: number;
  workerRunning: boolean;
  registeredWorkers: AutomationWorkerType[];
  checkedAt: string;
}

export interface SyncRunDTO {
  id: string;
  triggerType: string;
  providerCode: string;
  country: string;
  industry: string;
  keyword: string;
  status: string;
  fetchedCount: number;
  newCompaniesCount: number;
  existingCompaniesCount: number;
  newLeadsCount: number;
  qualifiedLeadsCount: number;
  duplicatesSkipped: number;
  failedCount: number;
  stepHistory?: Array<{ step: number; name: string; status: string; detail?: string }> | null;
  errorMessage?: string | null;
  startedAt: string;
  completedAt?: string | null;
}

export interface SyncFailedRecordDTO {
  id: string;
  syncRunId: string;
  providerCode: string;
  companyName: string;
  domain?: string | null;
  errorMessage: string;
  attempts: number;
  resolved: boolean;
  createdAt: string;
}

export interface ProviderQuotaDTO {
  providerCode: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  windowResetAt: string;
}

export interface SyncStatsDTO {
  totalRuns: number;
  totalNewLeads: number;
  totalQualifiedLeads: number;
  totalDuplicatesSkipped: number;
  unresolvedFailures: number;
  lastSyncAt: string | null;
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
