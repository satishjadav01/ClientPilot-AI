'use client';

import { useEffect, useState } from 'react';
import type { OverviewMetricsResponse, ServiceHealthResponse } from '@clientpilot/shared';
import {
  Activity,
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  Globe2,
  Mail,
  MailCheck,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { ChartCard } from '@/components/dashboard/chart-card';
import { DistributionCard } from '@/components/dashboard/distribution-card';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { RecentLeadsCard } from '@/components/dashboard/recent-leads-card';
import { WorldLeadsMap } from '@/components/dashboard/world-leads-map';

const INITIAL_METRICS: OverviewMetricsResponse = {
  kpis: {
    totalDiscoveredLeads: 0,
    newLeadsToday: 0,
    qualifiedLeads: 0,
    availableBusinessEmails: 0,
    verifiedEmails: 0,
    availablePhoneNumbers: 0,
    companiesAnalyzed: 0,
    activeDiscoveryJobs: 0,
  },
  discoveryChart: [],
  countryDistribution: [],
  industryDistribution: [],
  recentLeads: [],
};

export function OverviewView() {
  const { authFetch } = useAuth();
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<ServiceHealthResponse | null>(null);
  const [metrics, setMetrics] = useState<OverviewMetricsResponse>(INITIAL_METRICS);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [healthRes, overviewRes] = await Promise.allSettled([
          fetch('/api/health', { cache: 'no-store' }),
          authFetch('/api/overview', { cache: 'no-store' }),
        ]);

        if (active && healthRes.status === 'fulfilled' && healthRes.value.ok) {
          const json = (await healthRes.value.json()) as ServiceHealthResponse;
          setHealth(json);
        }
        if (active && overviewRes.status === 'fulfilled' && overviewRes.value.ok) {
          const json = (await overviewRes.value.json()) as { data?: OverviewMetricsResponse };
          if (json.data) setMetrics(json.data);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [authFetch]);

  const kpis = [
    {
      title: 'Total Discovered Leads',
      value: metrics.kpis.totalDiscoveredLeads,
      hint: 'Across all discovery sources',
      icon: Users,
    },
    {
      title: 'New Leads Today',
      value: metrics.kpis.newLeadsToday,
      hint: 'Discovered since 00:00 UTC',
      icon: Sparkles,
    },
    {
      title: 'Qualified Leads',
      value: metrics.kpis.qualifiedLeads,
      hint: 'Scored against ICP criteria',
      icon: ShieldCheck,
    },
    {
      title: 'Available Business Emails',
      value: metrics.kpis.availableBusinessEmails,
      hint: 'Extracted from company domains',
      icon: Mail,
    },
    {
      title: 'Verified Emails',
      value: metrics.kpis.verifiedEmails,
      hint: 'SMTP & MX verified contacts',
      icon: MailCheck,
    },
    {
      title: 'Available Phone Numbers',
      value: metrics.kpis.availablePhoneNumbers,
      hint: 'Direct & office phone numbers',
      icon: Phone,
    },
    {
      title: 'Companies Analyzed',
      value: metrics.kpis.companiesAnalyzed,
      hint: 'Websites & firmographics scanned',
      icon: Building2,
    },
    {
      title: 'Active Discovery Jobs',
      value: metrics.kpis.activeDiscoveryJobs,
      hint: 'BullMQ background queue',
      icon: Activity,
    },
  ];

  const statusBadgeVariant =
    health?.status === 'healthy'
      ? 'success'
      : health?.status === 'degraded'
        ? 'warning'
        : 'outline';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5 text-sm">
          <Compass className="h-4 w-4 text-primary" />
          <span className="font-medium">Pipeline Status:</span>
          <span className="text-muted-foreground">
            {metrics.kpis.totalDiscoveredLeads === 0
              ? 'Ready for client discovery — no live leads ingested yet.'
              : `${metrics.kpis.totalDiscoveredLeads} leads indexed in PostgreSQL.`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">System Health:</span>
          <Badge variant={statusBadgeVariant}>
            {loading ? 'checking...' : (health?.status ?? 'offline')}
          </Badge>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <KpiCard
            key={kpi.title}
            title={kpi.title}
            value={kpi.value}
            hint={kpi.hint}
            icon={kpi.icon}
            loading={loading}
          />
        ))}
      </section>

      <ChartCard
        title="Lead Discovery Chart"
        description="Daily discovered and enriched leads across active campaigns"
        data={metrics.discoveryChart}
        loading={loading}
      />

      <WorldLeadsMap />

      <section className="grid gap-4 lg:grid-cols-2">
        <DistributionCard
          title="Country-wise Distribution"
          description="Geographic breakdown of discovered leads"
          icon={Globe2}
          emptyText="Country metrics will populate once leads are discovered across regions."
          items={metrics.countryDistribution}
          loading={loading}
        />
        <DistributionCard
          title="Industry-wise Distribution"
          description="Sector breakdown of analyzed companies"
          icon={Briefcase}
          emptyText="Industry segments will appear here after your first company scan."
          items={metrics.industryDistribution}
          loading={loading}
        />
      </section>

      <RecentLeadsCard
        leads={metrics.recentLeads.map((l) => ({
          id: l.id,
          companyName: l.companyName,
          country: l.country,
          industry: l.industry,
          email: l.email ?? undefined,
          score: l.score ?? undefined,
          status: l.status,
        }))}
        loading={loading}
      />
    </div>
  );
}
