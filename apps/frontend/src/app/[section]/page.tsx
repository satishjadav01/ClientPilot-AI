import { notFound } from 'next/navigation';
import {
  BarChart3,
  Bot,
  BrainCircuit,
  Building2,
  Compass,
  Contact,
  Gauge,
  Globe,
  LayoutDashboard,
  type LucideIcon,
  Plug,
  Repeat,
  Send,
  Settings,
  Users,
  Workflow,
} from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { EmptyState } from '@/components/dashboard/empty-state';
import { ProfileSessionsPanel } from '@/components/profile-sessions-panel';
import { SystemHealthPanel } from '@/components/system-health-panel';
import { DASHBOARD_NAV_ITEMS, getNavItemBySlug, type NavItemConfig } from '@/lib/navigation';

const ICON_MAP: Record<NavItemConfig['iconName'], LucideIcon> = {
  LayoutDashboard,
  Compass,
  Users,
  Building2,
  Contact,
  Globe,
  BrainCircuit,
  Gauge,
  Send,
  Repeat,
  BarChart3,
  Workflow,
  Bot,
  Plug,
  Settings,
};

const DEDICATED_SLUGS = new Set([
  'overview',
  'discover-clients',
  'all-leads',
  'companies',
  'contacts',
  'website-analysis',
  'ai-agents',
  'lead-scoring',
  'automation',
]);

export function generateStaticParams() {
  return DASHBOARD_NAV_ITEMS.filter((item) => !DEDICATED_SLUGS.has(item.slug)).map((item) => ({
    section: item.slug,
  }));
}

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const item = getNavItemBySlug(section);

  if (!item || item.slug === 'overview') {
    notFound();
  }

  const Icon = ICON_MAP[item.iconName];
  const showSystemHealth = item.slug === 'settings' || item.slug === 'integrations';

  return (
    <DashboardShell title={item.label} subtitle={item.description}>
      <div className="space-y-6">
        <EmptyState
          icon={Icon}
          title={item.emptyTitle}
          description={item.emptyDescription}
          actionLabel={item.ctaLabel}
          actionHref={item.ctaLabel ? '/discover-clients' : undefined}
        />

        {item.slug === 'settings' ? <ProfileSessionsPanel /> : null}
        {showSystemHealth ? <SystemHealthPanel /> : null}
      </div>
    </DashboardShell>
  );
}
