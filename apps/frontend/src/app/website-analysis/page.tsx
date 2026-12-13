'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  CompanyListItem,
  WebsiteAnalysisStatsDTO,
  WebsiteAuditItemDTO,
} from '@clientpilot/shared';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

      setAudits(auditsJson.data?.items ?? []);
      setStats(statsJson.data ?? null);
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
  }, [search, statusFilter, authFetch, selectedCompanyId]);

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

  return (
    <DashboardShell
      title="Website Analysis"
      subtitle="Playwright-powered website audits, safe browsing checks, and development opportunities"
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

              <label className="flex items-center gap-2 text-xs text-muted-foreground px-2">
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
                    <th className="pb-2.5 text-right font-medium">Report</th>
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
                      <td className="py-3 max-w-[200px] truncate">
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
                      <td className="py-3 text-right">
                        <Button size="sm" variant="ghost" onClick={() => setActiveAudit(audit)}>
                          Inspect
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
                <h2 className="text-base font-semibold">Website Audit Report</h2>
                <p className="text-xs text-muted-foreground break-all">{activeAudit.url}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setActiveAudit(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={auditBadgeVariant(activeAudit.status)}>{activeAudit.status}</Badge>
                <Badge variant="outline">SEO: {activeAudit.seoScore ?? 0}/100</Badge>
                <Badge variant="outline">
                  {activeAudit.mobileFriendly ? 'Mobile Friendly' : 'Mobile Issues'}
                </Badge>
                {(activeAudit.techStack ?? []).map((tech) => (
                  <Badge key={tech} variant="secondary">
                    {tech}
                  </Badge>
                ))}
              </div>

              {activeAudit.errorMessage && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                  {activeAudit.errorMessage}
                </div>
              )}

              {activeAudit.screenshotBase64 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Captured Screenshot
                  </h3>
                  <img
                    src={activeAudit.screenshotBase64}
                    alt={`Screenshot of ${activeAudit.url}`}
                    className="w-full rounded-lg border object-cover"
                  />
                </div>
              )}

              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <AlertTriangle className="h-3.5 w-3.5" /> Detected Issues (
                  {activeAudit.issues?.length ?? 0})
                </h3>
                {(activeAudit.issues ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No major issues detected.</p>
                ) : (
                  <div className="space-y-2">
                    {(activeAudit.issues ?? []).map((issue, idx) => (
                      <div key={idx} className="rounded-lg border bg-card p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{issue.title}</span>
                          <Badge variant={issue.severity === 'HIGH' ? 'destructive' : 'outline'}>
                            {issue.severity}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground">{issue.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Lightbulb className="h-3.5 w-3.5" /> Development Opportunities (
                  {activeAudit.opportunities?.length ?? 0})
                </h3>
                {(activeAudit.opportunities ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No opportunities identified.</p>
                ) : (
                  <div className="space-y-2">
                    {(activeAudit.opportunities ?? []).map((opp, idx) => (
                      <div key={idx} className="rounded-lg border bg-card p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{opp.title}</span>
                          <Badge variant="secondary">{opp.impact} IMPACT</Badge>
                        </div>
                        <p className="text-muted-foreground">{opp.recommendation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {activeAudit.findings && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Technical Findings (All 11 Checks)
                  </h3>
                  <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 text-[11px]">
                    {JSON.stringify(activeAudit.findings, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
