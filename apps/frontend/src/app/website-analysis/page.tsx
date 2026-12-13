'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  AuditComparisonDTO,
  CompanyListItem,
  StructuredAuditReportDTO,
  WebsiteAnalysisStatsDTO,
  WebsiteAuditItemDTO,
} from '@clientpilot/shared';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  GitCompare,
  Globe,
  Lightbulb,
  Play,
  Search,
  ShieldAlert,
  Smartphone,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { EmptyState } from '@/components/dashboard/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function auditBadgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'COMPLETED') return 'default';
  if (status === 'FAILED' || status === 'BLOCKED') return 'destructive';
  return 'outline';
}

export default function WebsiteAnalysisPage() {
  const { authFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [audits, setAudits] = useState<WebsiteAuditItemDTO[]>([]);
  const [stats, setStats] = useState<WebsiteAnalysisStatsDTO | null>(null);
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);

  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [captureScreenshot, setCaptureScreenshot] = useState(true);
  const [runningAudit, setRunningAudit] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [activeAudit, setActiveAudit] = useState<WebsiteAuditItemDTO | null>(null);
  const [structuredReport, setStructuredReport] = useState<StructuredAuditReportDTO | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const [baseAuditId, setBaseAuditId] = useState('');
  const [targetAuditId, setTargetAuditId] = useState('');
  const [comparison, setComparison] = useState<AuditComparisonDTO | null>(null);
  const [comparing, setComparing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);

      const [auditsRes, statsRes, companiesRes] = await Promise.all([
        authFetch(`/api/website-audits?${params.toString()}`, { cache: 'no-store' }),
        authFetch('/api/website-audits/stats', { cache: 'no-store' }),
        authFetch('/api/companies?limit=50', { cache: 'no-store' }),
      ]);

      const auditsJson = (await auditsRes.json()) as { data?: { items?: WebsiteAuditItemDTO[] } };
      const statsJson = (await statsRes.json()) as { data?: WebsiteAnalysisStatsDTO };
      const companiesJson = (await companiesRes.json()) as { data?: { items?: CompanyListItem[] } };

      const auditItems = auditsJson.data?.items ?? [];
      setAudits(auditItems);
      setStats(statsJson.data ?? null);
      if (auditItems.length >= 2 && !baseAuditId && !targetAuditId) {
        setBaseAuditId(auditItems[1]!.id);
        setTargetAuditId(auditItems[0]!.id);
      }

      const companyItems = companiesJson.data?.items ?? [];
      setCompanies(companyItems);
      if (!selectedCompanyId && companyItems.length > 0) {
        setSelectedCompanyId(companyItems[0]!.id);
      }
    } catch {
      setAudits([]);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, authFetch, selectedCompanyId, baseAuditId, targetAuditId]);

  useEffect(() => {
    const timer = setTimeout(() => void loadData(), 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleRunAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCompanyId) {
      setBanner('Please select a company to audit.');
      return;
    }
    setRunningAudit(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/website-audits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          ...(customUrl.trim() ? { url: customUrl.trim() } : {}),
          captureScreenshot,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: WebsiteAuditItemDTO;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setBanner(json.error ?? 'Website audit failed.');
      } else {
        setBanner(`Audit finished with status: ${json.data?.status ?? 'COMPLETED'}`);
        setCustomUrl('');
        await loadData();
      }
    } finally {
      setRunningAudit(false);
    }
  }

  async function handleInspectAudit(audit: WebsiteAuditItemDTO) {
    setActiveAudit(audit);
    setStructuredReport(null);
    setReportLoading(true);
    try {
      const res = await authFetch(`/api/website-audits/${encodeURIComponent(audit.id)}/report`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as { data?: StructuredAuditReportDTO };
      setStructuredReport(json.data ?? null);
    } finally {
      setReportLoading(false);
    }
  }

  async function handleExportPdf(auditId: string) {
    const res = await authFetch(`/api/website-audits/${encodeURIComponent(auditId)}/pdf`);
    if (!res.ok) {
      setBanner('Failed to export PDF report.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `website-audit-${auditId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCompare() {
    if (!baseAuditId || !targetAuditId || baseAuditId === targetAuditId) {
      setBanner('Select two different audits to compare.');
      return;
    }
    setComparing(true);
    setBanner(null);
    try {
      const res = await authFetch(
        `/api/website-audits/compare?baseId=${encodeURIComponent(baseAuditId)}&targetId=${encodeURIComponent(targetAuditId)}`,
        { cache: 'no-store' }
      );
      const json = (await res.json()) as { data?: AuditComparisonDTO };
      setComparison(json.data ?? null);
    } finally {
      setComparing(false);
    }
  }

  const maxTrendCount = Math.max(1, ...(stats?.recentTrend ?? []).map((p) => p.count));
  const maxDistCount = Math.max(1, ...(stats?.seoDistribution ?? []).map((d) => d.count));

  return (
    <DashboardShell
      title="Website Audit & Reporting"
      subtitle="Structured 10-section audit reports, PDF export, audit comparison, and trend charts"
    >
      <div className="space-y-5">
        {stats && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total Audits</p>
                  <p className="text-2xl font-semibold">{stats.totalAudits}</p>
                </div>
                <Globe className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Completed</p>
                  <p className="text-2xl font-semibold">{stats.completedAudits}</p>
                </div>
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Blocked / Failed</p>
                  <p className="text-2xl font-semibold">
                    {stats.blockedAudits + stats.failedAudits}
                  </p>
                </div>
                <ShieldAlert className="h-5 w-5 text-destructive" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Avg SEO Score</p>
                  <p className="text-2xl font-semibold">{stats.averageSeoScore}/100</p>
                </div>
                <Lightbulb className="h-5 w-5 text-amber-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Mobile Friendly</p>
                  <p className="text-2xl font-semibold">{stats.mobileFriendlyCount}</p>
                </div>
                <Smartphone className="h-5 w-5 text-emerald-500" />
              </CardContent>
            </Card>
          </div>
        )}

        {stats && ((stats.recentTrend?.length ?? 0) > 0 || (stats.seoDistribution?.length ?? 0) > 0) && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4 text-primary" /> Audit Activity & Avg SEO Trend
                </CardTitle>
                <CardDescription>Audits executed over recent dates</CardDescription>
              </CardHeader>
              <CardContent>
                {(stats.recentTrend ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No audit trend data yet.</p>
                ) : (
                  <div className="flex h-36 items-end gap-2 pt-2">
                    {(stats.recentTrend ?? []).map((pt) => (
                      <div key={pt.label} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] text-muted-foreground">
                          {pt.count} ({pt.avgSeo})
                        </span>
                        <div
                          className="w-full max-w-[36px] rounded-t bg-primary/80 transition-all"
                          style={{ height: `${Math.max(8, Math.round((pt.count / maxTrendCount) * 84))}px` }}
                          title={`${pt.label}: ${pt.count} audits, avg SEO ${pt.avgSeo}/100`}
                        />
                        <span className="text-[10px] text-muted-foreground">{pt.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Audit Compliance Breakdown</CardTitle>
                <CardDescription>Status, SSL, and mobile-friendliness across audits</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(stats.seoDistribution ?? []).map((entry) => (
                  <div key={entry.label} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{entry.label}</span>
                      <span className="font-medium">{entry.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.round((entry.count / maxDistCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run Safe Website Audit</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleRunAudit(e)} className="grid gap-3 md:grid-cols-4">
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                aria-label="Select company"
              >
                <option value="">Select discovered company...</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.domain})
                  </option>
                ))}
              </select>

              <input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="Optional override URL (https://...)"
                className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
              />

              <label className="flex items-center gap-2 px-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={captureScreenshot}
                  onChange={(e) => setCaptureScreenshot(e.target.checked)}
                />
                Capture screenshot (when permitted)
              </label>

              <Button type="submit" disabled={runningAudit || !selectedCompanyId}>
                <Play className="mr-2 h-4 w-4" />
                {runningAudit ? 'Analyzing...' : 'Analyze Website'}
              </Button>
            </form>
            <p className="mt-2 text-xs text-muted-foreground">
              Safe browsing enabled: public HTTP/HTTPS only; localhost, private IP ranges, and
              cloud metadata endpoints are blocked; file downloads are disabled.
            </p>
          </CardContent>
        </Card>

        {audits.length >= 2 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitCompare className="h-4 w-4 text-primary" /> Compare Website Audits
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <select
                  value={baseAuditId}
                  onChange={(e) => setBaseAuditId(e.target.value)}
                  className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                  aria-label="Base audit"
                >
                  {audits.map((a) => (
                    <option key={a.id} value={a.id}>
                      Base: {a.company?.name ?? a.url} ({new Date(a.auditedAt).toLocaleDateString()})
                    </option>
                  ))}
                </select>
                <select
                  value={targetAuditId}
                  onChange={(e) => setTargetAuditId(e.target.value)}
                  className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                  aria-label="Target audit"
                >
                  {audits.map((a) => (
                    <option key={a.id} value={a.id}>
                      Target: {a.company?.name ?? a.url} ({new Date(a.auditedAt).toLocaleDateString()})
                    </option>
                  ))}
                </select>
                <Button variant="outline" disabled={comparing} onClick={() => void handleCompare()}>
                  {comparing ? 'Comparing...' : 'Compare Audits'}
                </Button>
              </div>

              {comparison && (
                <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-muted-foreground">SEO Score Delta</p>
                    <p className="text-base font-semibold">
                      {comparison.deltas.seoScoreDelta !== null
                        ? `${comparison.deltas.seoScoreDelta >= 0 ? '+' : ''}${comparison.deltas.seoScoreDelta}`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Load Time Delta</p>
                    <p className="text-base font-semibold">
                      {comparison.deltas.loadTimeMsDelta !== null
                        ? `${comparison.deltas.loadTimeMsDelta >= 0 ? '+' : ''}${comparison.deltas.loadTimeMsDelta}ms`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Resolved Issues</p>
                    <p className="text-base font-semibold">{comparison.resolvedIssues.length}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">New Issues</p>
                    <p className="text-base font-semibold">{comparison.newIssues.length}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {banner && (
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {banner}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-[260px] flex-1 items-center gap-2 rounded-lg border bg-card px-3 py-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search audits by company, domain, or URL..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            aria-label="Filter by audit status"
          >
            <option value="">All Audit Statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="BLOCKED">Blocked</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>

        {loading ? (
          <Card>
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ) : audits.length === 0 ? (
          <EmptyState
            icon={Globe}
            title="No websites analyzed yet"
            description="Run a Playwright website audit above to inspect availability, mobile responsiveness, SEO, accessibility, and development opportunities."
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Website Audit History ({audits.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2.5 font-medium">Company</th>
                    <th className="pb-2.5 font-medium">URL</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">HTTP / SSL</th>
                    <th className="pb-2.5 font-medium">Load Time</th>
                    <th className="pb-2.5 font-medium">SEO</th>
                    <th className="pb-2.5 font-medium">Issues</th>
                    <th className="pb-2.5 font-medium">Opportunities</th>
                    <th className="pb-2.5 font-medium">Audited At</th>
                    <th className="pb-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {audits.map((audit) => (
                    <tr key={audit.id} className="hover:bg-muted/40">
                      <td className="py-3 font-medium">
                        {audit.company ? (
                          <Link
                            href={`/companies/${audit.company.id}`}
                            className="text-primary hover:underline"
                          >
                            {audit.company.name}
                          </Link>
                        ) : (
                          audit.companyId
                        )}
                      </td>
                      <td className="max-w-[200px] truncate py-3">
                        <a
                          href={audit.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline"
                        >
                          {audit.url}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </td>
                      <td className="py-3">
                        <Badge variant={auditBadgeVariant(audit.status)}>{audit.status}</Badge>
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {audit.httpStatus ?? '—'} · {audit.sslValid ? 'HTTPS' : 'No SSL'}
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {audit.loadTimeMs != null ? `${audit.loadTimeMs}ms` : '—'}
                      </td>
                      <td className="py-3 font-medium">{audit.seoScore ?? 0}/100</td>
                      <td className="py-3 text-xs">{audit.issues?.length ?? 0}</td>
                      <td className="py-3 text-xs">{audit.opportunities?.length ?? 0}</td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {new Date(audit.auditedAt).toLocaleString()}
                      </td>
                      <td className="space-x-1 whitespace-nowrap py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleInspectAudit(audit)}
                        >
                          Report
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleExportPdf(audit.id)}
                          title="Export PDF report"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      {activeAudit && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setActiveAudit(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="flex h-full w-full max-w-2xl flex-col border-l bg-background shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2 className="text-base font-semibold">Structured Website Audit Report</h2>
                <p className="break-all text-xs text-muted-foreground">{activeAudit.url}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleExportPdf(activeAudit.id)}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Export PDF
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setActiveAudit(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {reportLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : structuredReport ? (
                <>
                  <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
                    <p className="font-medium">Performance Measurement Notice</p>
                    <p className="text-muted-foreground">{structuredReport.performanceDisclaimer}</p>
                    <p className="text-muted-foreground">
                      Cited URLs: {structuredReport.citedUrls.join(', ')}
                    </p>
                  </div>

                  {activeAudit.screenshotBase64 && (
                    <img
                      src={activeAudit.screenshotBase64}
                      alt={`Screenshot of ${activeAudit.url}`}
                      className="w-full rounded-lg border object-cover"
                    />
                  )}

                  {[
                    ['1. Website Overview', structuredReport.sections.websiteOverview],
                    ['2. Design Observations', structuredReport.sections.designObservations],
                    ['3. Mobile Responsiveness', structuredReport.sections.mobileResponsiveness],
                    ['4. Performance Observations', structuredReport.sections.performanceObservations],
                    ['5. SEO Observations', structuredReport.sections.seoObservations],
                    ['6. Accessibility Observations', structuredReport.sections.accessibilityObservations],
                  ].map(([title, data]) => (
                    <div key={String(title)} className="rounded-lg border bg-card p-3 space-y-1">
                      <h3 className="font-semibold">{String(title)}</h3>
                      <pre className="overflow-auto whitespace-pre-wrap text-[11px] text-muted-foreground">
                        {JSON.stringify(data, null, 2)}
                      </pre>
                    </div>
                  ))}

                  <div className="rounded-lg border bg-card p-3 space-y-1.5">
                    <h3 className="font-semibold">7. Technology Detection</h3>
                    {structuredReport.sections.technologyDetection.length === 0 ? (
                      <p className="text-muted-foreground">No technologies detected.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {structuredReport.sections.technologyDetection.map((t, i) => (
                          <Badge key={i} variant="secondary">
                            {t.name} ({t.confidence})
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border bg-card p-3 space-y-1">
                    <h3 className="font-semibold">8. Missing Functionality</h3>
                    {structuredReport.sections.missingFunctionality.length === 0 ? (
                      <p className="text-muted-foreground">None identified.</p>
                    ) : (
                      <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                        {structuredReport.sections.missingFunctionality.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-lg border bg-card p-3 space-y-1.5">
                    <h3 className="flex items-center gap-1 font-semibold">
                      <Lightbulb className="h-3.5 w-3.5" /> 9. Potential Development Opportunities
                    </h3>
                    {structuredReport.sections.potentialDevelopmentOpportunities.map((opp, i) => (
                      <div key={i} className="border-t pt-1.5">
                        <span className="font-medium">[{opp.impact}] {opp.title}:</span>{' '}
                        <span className="text-muted-foreground">{opp.recommendation}</span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border bg-card p-3 space-y-1.5">
                    <h3 className="flex items-center gap-1 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5" /> 10. Suggested Improvements
                    </h3>
                    {structuredReport.sections.suggestedImprovements.map((imp, i) => (
                      <div key={i} className="border-t pt-1.5">
                        <span className="font-medium">[{imp.priority}] {imp.title}:</span>{' '}
                        <span className="text-muted-foreground">{imp.recommendation}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">Report unavailable.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
