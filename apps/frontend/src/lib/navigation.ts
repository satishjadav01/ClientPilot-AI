export interface NavItemConfig {
  slug: string;
  href: string;
  label: string;
  group: 'Core' | 'Intelligence' | 'Engagement' | 'Platform';
  iconName:
    | 'LayoutDashboard'
    | 'Compass'
    | 'Users'
    | 'Building2'
    | 'Contact'
    | 'Globe'
    | 'BrainCircuit'
    | 'Gauge'
    | 'Send'
    | 'Repeat'
    | 'BarChart3'
    | 'Workflow'
    | 'Bot'
    | 'Plug'
    | 'Settings';
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  ctaLabel?: string;
}

export const DASHBOARD_NAV_ITEMS: NavItemConfig[] = [
  {
    slug: 'overview',
    href: '/',
    label: 'Overview',
    group: 'Core',
    iconName: 'LayoutDashboard',
    description: 'Real-time discovery metrics, regional distribution, and pipeline health.',
    emptyTitle: 'No discovery data yet',
    emptyDescription: 'Launch a discovery job to populate your worldwide lead pipeline.',
  },
  {
    slug: 'discover-clients',
    href: '/discover-clients',
    label: 'Discover Clients',
    group: 'Core',
    iconName: 'Compass',
    description: 'Search global markets by industry, geography, technology stack, and intent signals.',
    emptyTitle: 'Ready to discover global clients',
    emptyDescription:
      'Configure target countries, industries, and company size filters to start an AI discovery job.',
    ctaLabel: 'Configure Discovery Job',
  },
  {
    slug: 'all-leads',
    href: '/all-leads',
    label: 'All Leads',
    group: 'Core',
    iconName: 'Users',
    description: 'Unified directory of discovered prospects, enrichment status, and qualification scores.',
    emptyTitle: 'No leads in your pipeline yet',
    emptyDescription:
      'Discovered prospects will appear here with verified emails, phone numbers, and AI scores.',
    ctaLabel: 'Start Client Discovery',
  },
  {
    slug: 'companies',
    href: '/companies',
    label: 'Companies',
    group: 'Core',
    iconName: 'Building2',
    description: 'Firmographic profiles, headquarters, headcount, and digital footprint for target accounts.',
    emptyTitle: 'No companies indexed yet',
    emptyDescription:
      'Run a discovery campaign or import domains to build enriched company profiles.',
  },
  {
    slug: 'contacts',
    href: '/contacts',
    label: 'Contacts',
    group: 'Core',
    iconName: 'Contact',
    description: 'Decision-makers, verified business emails, direct dials, and role classification.',
    emptyTitle: 'No contacts enriched yet',
    emptyDescription:
      'Verified decision-maker emails and phone numbers will be listed here once enrichment runs.',
  },
  {
    slug: 'website-analysis',
    href: '/website-analysis',
    label: 'Website Analysis',
    group: 'Intelligence',
    iconName: 'Globe',
    description: 'Automated crawling of target websites for tech stack, SEO gaps, and buying signals.',
    emptyTitle: 'No websites analyzed yet',
    emptyDescription:
      'Queue a website analysis job to inspect tech stacks, performance signals, and service needs.',
  },
  {
    slug: 'ai-intelligence',
    href: '/ai-intelligence',
    label: 'AI Intelligence',
    group: 'Intelligence',
    iconName: 'BrainCircuit',
    description: 'AI-extracted pain points, growth signals, and personalized value propositions.',
    emptyTitle: 'No AI intelligence briefs generated',
    emptyDescription:
      'Once leads are analyzed by the FastAPI AI service, strategic insights will appear here.',
  },
  {
    slug: 'lead-scoring',
    href: '/lead-scoring',
    label: 'Lead Scoring',
    group: 'Intelligence',
    iconName: 'Gauge',
    description: 'ICP fit scoring models, qualification thresholds, and priority tiers.',
    emptyTitle: 'No scored leads yet',
    emptyDescription:
      'Define your Ideal Customer Profile criteria to automatically rank incoming leads.',
  },
  {
    slug: 'outreach',
    href: '/outreach',
    label: 'Outreach',
    group: 'Engagement',
    iconName: 'Send',
    description: 'AI-personalized multi-channel outreach sequences and campaign delivery.',
    emptyTitle: 'No outreach campaigns active',
    emptyDescription:
      'Create an outreach sequence once you have qualified leads with verified business emails.',
  },
  {
    slug: 'follow-ups',
    href: '/follow-ups',
    label: 'Follow-ups',
    group: 'Engagement',
    iconName: 'Repeat',
    description: 'Scheduled follow-up cadences, reply detection, and task reminders.',
    emptyTitle: 'No follow-ups scheduled',
    emptyDescription:
      'Automated and manual follow-up tasks from active outreach sequences will appear here.',
  },
  {
    slug: 'analytics',
    href: '/analytics',
    label: 'Analytics',
    group: 'Engagement',
    iconName: 'BarChart3',
    description: 'Conversion funnels, email verification rates, and regional discovery performance.',
    emptyTitle: 'Analytics awaiting pipeline activity',
    emptyDescription:
      'Charts and conversion metrics will populate automatically as discovery and outreach run.',
  },
  {
    slug: 'automation',
    href: '/automation',
    label: 'Automation',
    group: 'Platform',
    iconName: 'Workflow',
    description: 'BullMQ background job queues, recurring discovery schedules, and workflow rules.',
    emptyTitle: 'No active automation rules',
    emptyDescription:
      'Schedule recurring lead discovery and enrichment pipelines powered by Redis and BullMQ.',
  },
  {
    slug: 'ai-agents',
    href: '/ai-agents',
    label: 'AI Agents',
    group: 'Platform',
    iconName: 'Bot',
    description: 'Autonomous research, enrichment, and qualification agents running on FastAPI.',
    emptyTitle: 'No AI agents deployed',
    emptyDescription:
      'Configure specialized discovery and research agents connected to the Python AI service.',
  },
  {
    slug: 'integrations',
    href: '/integrations',
    label: 'Integrations',
    group: 'Platform',
    iconName: 'Plug',
    description: 'Connected services, CRM syncs, email providers, and live infrastructure health.',
    emptyTitle: 'No external integrations connected',
    emptyDescription:
      'Connect SMTP, CRM, or enrichment providers to extend your ClientPilot AI workflow.',
  },
  {
    slug: 'settings',
    href: '/settings',
    label: 'Settings',
    group: 'Platform',
    iconName: 'Settings',
    description: 'Workspace preferences, API configuration, database status, and environment health.',
    emptyTitle: 'Workspace settings',
    emptyDescription:
      'Manage your ClientPilot AI workspace configuration and monitor core service health.',
  },
];

export const NAV_GROUPS: Array<NavItemConfig['group']> = [
  'Core',
  'Intelligence',
  'Engagement',
  'Platform',
];

export function getNavItemBySlug(slug: string): NavItemConfig | undefined {
  return DASHBOARD_NAV_ITEMS.find((item) => item.slug === slug);
}
