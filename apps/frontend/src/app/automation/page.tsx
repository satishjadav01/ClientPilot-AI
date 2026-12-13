'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  AutomationDashboardStatsDTO,
  AutomationJobDTO,
  AutomationRuleDTO,
  AutomationWorkerType,
  CompanyListItem,
  ProviderQuotaDTO,
  SyncFailedRecordDTO,
  SyncRunDTO,
  SyncStatsDTO,
  WorkerHealthDTO,
} from '@clientpilot/shared';
import {
  Activity,
  CalendarClock,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  Server,
  Workflow,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const WORKER_TYPES: AutomationWorkerType[] = [
  'BUSINESS_DISCOVERY',
  'FREELANCE_DISCOVERY',
  'COMPANY_ENRICHMENT',
  'EMAIL_DISCOVERY',
  'PHONE_DISCOVERY',
  'CONTACT_VERIFICATION',
  'WEBSITE_ANALYSIS',
  'AI_RESEARCH',
  'LEAD_SCORING',
  'DAILY_REPORTS',
];

function jobBadgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'COMPLETED') return 'default';
  if (status === 'FAILED') return 'destructive';
  if (status === 'RUNNING') return 'secondary';
  return 'outline';
}

export default function AutomationPage() {
  const { authFetch } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<AutomationDashboardStatsDTO | null>(null);
  const [health, setHealth] = useState<WorkerHealthDTO | null>(null);
  const [jobs, setJobs] = useState<AutomationJobDTO[]>([]);
  const [rules, setRules] = useState<AutomationRuleDTO[]>([]);
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);

  const [workerType, setWorkerType] = useState<AutomationWorkerType>('DAILY_REPORTS');
  const [companyId, setCompanyId] = useState('');
  const [priority, setPriority] = useState(5);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [delaySeconds, setDelaySeconds] = useState(0);
  const [enqueueing, setEnqueueing] = useState(false);

  const [ruleName, setRuleName] = useState('');
  const [ruleWorker, setRuleWorker] = useState<AutomationWorkerType>('DAILY_REPORTS');
  const [ruleCron, setRuleCron] = useState('0 8 * * *');
  const [savingRule, setSavingRule] = useState(false);

  const [banner, setBanner] = useState<string | null>(null);
  const [activeLogsJobId, setActiveLogsJobId] = useState<string | null>(null);
  const [logs, setLogs] = useState<Array<{ id: string; level: string; message: string; createdAt: string }>>([]);

  const [syncStats, setSyncStats] = useState<SyncStatsDTO | null>(null);
  const [syncRuns, setSyncRuns] = useState<SyncRunDTO[]>([]);
  const [syncFailed, setSyncFailed] = useState<SyncFailedRecordDTO[]>([]);
  const [quotas, setQuotas] = useState<ProviderQuotaDTO[]>([]);
  const [runningSync, setRunningSync] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, healthRes, jobsRes, rulesRes, cmpRes, syncStatsRes, syncRunsRes, syncFailedRes, quotasRes] = await Promise.all([
        authFetch('/api/automation/stats', { cache: 'no-store' }),
        authFetch('/api/automation/health', { cache: 'no-store' }),
        authFetch('/api/automation/jobs?limit=30', { cache: 'no-store' }),
        authFetch('/api/automation/rules', { cache: 'no-store' }),
        authFetch('/api/companies?limit=50', { cache: 'no-store' }),
        authFetch('/api/sync/stats', { cache: 'no-store' }),
        authFetch('/api/sync/runs', { cache: 'no-store' }),
        authFetch('/api/sync/failed', { cache: 'no-store' }),
        authFetch('/api/sync/quotas', { cache: 'no-store' }),
      ]);

      const statsJson = (await statsRes.json()) as { data?: AutomationDashboardStatsDTO };
      const healthJson = (await healthRes.json()) as { data?: WorkerHealthDTO };
      const jobsJson = (await jobsRes.json()) as { data?: { items?: AutomationJobDTO[] } };
      const rulesJson = (await rulesRes.json()) as { data?: { items?: AutomationRuleDTO[] } };
      const cmpJson = (await cmpRes.json()) as { data?: { items?: CompanyListItem[] } };
      const syncStatsJson = (await syncStatsRes.json()) as { data?: SyncStatsDTO };
      const syncRunsJson = (await syncRunsRes.json()) as { data?: { items?: SyncRunDTO[] } };
      const syncFailedJson = (await syncFailedRes.json()) as { data?: { items?: SyncFailedRecordDTO[] } };
      const quotasJson = (await quotasRes.json()) as { data?: { items?: ProviderQuotaDTO[] } };

      setStats(statsJson.data ?? null);
      setHealth(healthJson.data ?? null);
      setJobs(jobsJson.data?.items ?? []);
      setRules(rulesJson.data?.items ?? []);
      setCompanies(cmpJson.data?.items ?? []);
      setSyncStats(syncStatsJson.data ?? null);
      setSyncRuns(syncRunsJson.data?.items ?? []);
      setSyncFailed(syncFailedJson.data?.items ?? []);
      setQuotas(quotasJson.data?.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleEnqueue(e: React.FormEvent) {
    e.preventDefault();
    setEnqueueing(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/automation/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workerType,
          priority,
          maxAttempts,
          delaySeconds,
          payload: companyId ? { companyId } : {},
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setBanner(json.error ?? 'Failed to enqueue job.');
      } else {
        setBanner(`Enqueued ${workerType} job.`);
        await loadAll();
      }
    } finally {
      setEnqueueing(false);
    }
  }

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleName.trim()) return;
    setSavingRule(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/automation/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: ruleName.trim(),
          workerType: ruleWorker,
          cronExpression: ruleCron.trim(),
          enabled: true,
        }),
      });
      if (res.ok) {
        setBanner(`Saved repeatable rule "${ruleName.trim()}".`);
        setRuleName('');
        await loadAll();
      }
    } finally {
      setSavingRule(false);
    }
  }

  async function handleToggleRule(rule: AutomationRuleDTO) {
    const res = await authFetch(`/api/automation/rules/${encodeURIComponent(rule.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    if (res.ok) await loadAll();
  }

  async function handleCancelJob(jobId: string) {
    const res = await authFetch(`/api/automation/jobs/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      setBanner('Job cancelled.');
      await loadAll();
    }
  }

  async function handleViewLogs(jobId: string) {
    setActiveLogsJobId(jobId);
    const res = await authFetch(`/api/automation/jobs/${encodeURIComponent(jobId)}/logs`, {
      cache: 'no-store',
    });
    const json = (await res.json()) as {
      data?: { items?: Array<{ id: string; level: string; message: string; createdAt: string }> };
    };
    setLogs(json.data?.items ?? []);
  }

  async function handleManualSync() {
    setRunningSync(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/sync/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'osm',
          country: 'United States',
          industry: 'Technology',
          keyword: 'software company',
          limit: 5,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: SyncRunDTO;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setBanner(json.error ?? 'Client sync failed.');
      } else {
        setBanner(
          `Sync completed: ${json.data?.newLeadsCount ?? 0} new leads, ${json.data?.duplicatesSkipped ?? 0} duplicates skipped.`
        );
        await loadAll();
      }
    } finally {
      setRunningSync(false);
    }
  }

  async function handleRetryFailedSync(id: string) {
    const res = await authFetch(`/api/sync/failed/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      setBanner('Retried failed sync record.');
      await loadAll();
    }
  }

  return (
    <DashboardShell
      title="Background Jobs & Automation"
      subtitle="Redis & BullMQ task queues, repeatable schedules, retries, DLQ, and worker health"
    >
      <div className="space-y-5">
        {stats && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Active Jobs</p>
                <p className="text-2xl font-semibold">{stats.activeJobs}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Completed Jobs</p>
                <p className="text-2xl font-semibold text-emerald-500">{stats.completedJobs}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Failed Jobs (DLQ: {stats.dlqCount})</p>
                <p className="text-2xl font-semibold text-destructive">{stats.failedJobs}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Pending Jobs</p>
                <p className="text-2xl font-semibold">{stats.pendingJobs}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Last Execution</p>
                <p className="text-xs font-medium mt-1">
                  {stats.lastExecutionAt
                    ? new Date(stats.lastExecutionAt).toLocaleString()
                    : '—'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Next Scheduled</p>
                <p className="text-xs font-medium mt-1">
                  {stats.nextScheduledExecutionAt
                    ? new Date(stats.nextScheduledExecutionAt).toLocaleString()
                    : '—'}
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {health && (
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-primary" />
                <span className="font-medium">Worker Health:</span>
                <Badge variant={health.redisOk ? 'default' : 'destructive'}>
                  Redis {health.redisOk ? `Connected (${health.redisLatencyMs}ms)` : 'Offline'}
                </Badge>
                <Badge variant={health.workerRunning ? 'default' : 'outline'}>
                  BullMQ Worker {health.workerRunning ? 'Running' : 'Standby'}
                </Badge>
                <span className="text-muted-foreground">
                  {health.registeredWorkers.length} worker handlers registered
                </span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => void loadAll()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
              </Button>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Play className="h-4 w-4 text-primary" /> Enqueue / Schedule Job
              </CardTitle>
              <CardDescription>
                Protected against duplicate active execution via deduplication keys
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleEnqueue(e)} className="grid gap-3 sm:grid-cols-2">
                <select
                  value={workerType}
                  onChange={(e) => setWorkerType(e.target.value as AutomationWorkerType)}
                  className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                  aria-label="Worker type"
                >
                  {WORKER_TYPES.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>

                <select
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                  aria-label="Target company"
                >
                  <option value="">All / Not company-specific</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <label className="text-xs space-y-1">
                  <span className="text-muted-foreground">Priority (1=highest, 10=lowest)</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value) || 5)}
                    className="w-full rounded-lg border bg-card px-3 py-1.5 text-sm"
                  />
                </label>

                <label className="text-xs space-y-1">
                  <span className="text-muted-foreground">Delay (seconds, 0=immediate)</span>
                  <input
                    type="number"
                    min={0}
                    max={86400}
                    value={delaySeconds}
                    onChange={(e) => setDelaySeconds(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border bg-card px-3 py-1.5 text-sm"
                  />
                </label>

                <label className="text-xs space-y-1">
                  <span className="text-muted-foreground">Max Retries (Exponential Backoff)</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(Number(e.target.value) || 3)}
                    className="w-full rounded-lg border bg-card px-3 py-1.5 text-sm"
                  />
                </label>

                <div className="flex items-end">
                  <Button type="submit" disabled={enqueueing} className="w-full">
                    {enqueueing ? 'Enqueueing...' : 'Enqueue Job'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClock className="h-4 w-4 text-primary" /> Repeatable Cron Rules
              </CardTitle>
              <CardDescription>Configure recurring BullMQ schedules</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={(e) => void handleSaveRule(e)} className="grid gap-2 sm:grid-cols-3">
                <input
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Rule name (e.g. Daily Report)"
                  className="rounded-lg border bg-card px-3 py-1.5 text-xs outline-none"
                />
                <select
                  value={ruleWorker}
                  onChange={(e) => setRuleWorker(e.target.value as AutomationWorkerType)}
                  className="rounded-lg border bg-card px-2 py-1.5 text-xs outline-none"
                >
                  {WORKER_TYPES.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    value={ruleCron}
                    onChange={(e) => setRuleCron(e.target.value)}
                    placeholder="0 8 * * *"
                    className="w-full rounded-lg border bg-card px-2 py-1.5 text-xs outline-none"
                  />
                  <Button type="submit" size="sm" disabled={savingRule || !ruleName.trim()}>
                    Save
                  </Button>
                </div>
              </form>

              <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                {rules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded border p-2">
                    <div>
                      <span className="font-medium">{r.name}</span> ·{' '}
                      <span className="text-muted-foreground">
                        {r.workerType} ({r.cronExpression})
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleToggleRule(r)}
                    >
                      {r.enabled ? 'Disable' : 'Enable'}
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {banner && (
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {banner}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Workflow className="h-4 w-4" /> Job Queue & Execution History ({jobs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : jobs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No automation jobs enqueued yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2.5 font-medium">Worker</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">Priority</th>
                    <th className="pb-2.5 font-medium">Attempts</th>
                    <th className="pb-2.5 font-medium">Created / Scheduled</th>
                    <th className="pb-2.5 font-medium">Error</th>
                    <th className="pb-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-muted/40">
                      <td className="py-3 font-medium">{job.workerType}</td>
                      <td className="py-3">
                        <Badge variant={jobBadgeVariant(job.status)}>{job.status}</Badge>
                      </td>
                      <td className="py-3 text-xs">{job.priority}</td>
                      <td className="py-3 text-xs">
                        {job.attemptsMade}/{job.maxAttempts}
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {new Date(job.scheduledFor ?? job.createdAt).toLocaleString()}
                      </td>
                      <td className="max-w-[180px] truncate py-3 text-xs text-destructive">
                        {job.errorMessage ?? '—'}
                      </td>
                      <td className="space-x-1 whitespace-nowrap py-3 text-right">
                        <Button size="sm" variant="ghost" onClick={() => void handleViewLogs(job.id)}>
                          Logs
                        </Button>
                        {(job.status === 'QUEUED' || job.status === 'RUNNING') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleCancelJob(job.id)}
                          >
                            Cancel
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {activeLogsJobId && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Execution Logs — {activeLogsJobId}</CardTitle>
              <Button size="sm" variant="ghost" onClick={() => setActiveLogsJobId(null)}>
                Close
              </Button>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs">
              {logs.length === 0 ? (
                <p className="text-muted-foreground">No logs recorded.</p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="flex items-start gap-2 rounded border p-2">
                    <Badge variant={l.level === 'ERROR' ? 'destructive' : 'outline'}>
                      {l.level}
                    </Badge>
                    <span className="flex-1">{l.message}</span>
                    <span className="text-muted-foreground">
                      {new Date(l.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="text-base">Automatic Client Synchronization & Quotas</CardTitle>
              <CardDescription>
                Idempotent 13-step discovery-to-qualification sync with verified-contact protection
              </CardDescription>
            </div>
            <Button size="sm" disabled={runningSync} onClick={() => void handleManualSync()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              {runningSync ? 'Syncing...' : 'Manual Resync'}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {syncStats && (
              <div className="grid gap-3 sm:grid-cols-5">
                <div className="rounded border p-2.5">
                  <p className="text-muted-foreground">Sync Runs</p>
                  <p className="text-lg font-semibold">{syncStats.totalRuns}</p>
                </div>
                <div className="rounded border p-2.5">
                  <p className="text-muted-foreground">New Leads</p>
                  <p className="text-lg font-semibold text-emerald-500">{syncStats.totalNewLeads}</p>
                </div>
                <div className="rounded border p-2.5">
                  <p className="text-muted-foreground">Qualified</p>
                  <p className="text-lg font-semibold">{syncStats.totalQualifiedLeads}</p>
                </div>
                <div className="rounded border p-2.5">
                  <p className="text-muted-foreground">Duplicates Skipped</p>
                  <p className="text-lg font-semibold">{syncStats.totalDuplicatesSkipped}</p>
                </div>
                <div className="rounded border p-2.5">
                  <p className="text-muted-foreground">Unresolved Failures</p>
                  <p className="text-lg font-semibold text-destructive">
                    {syncStats.unresolvedFailures}
                  </p>
                </div>
              </div>
            )}

            {quotas.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-5">
                {quotas.map((q) => (
                  <div key={q.providerCode} className="rounded border bg-muted/30 p-2">
                    <p className="font-medium">{q.providerCode}</p>
                    <p className="text-muted-foreground">
                      {q.usedToday} / {q.dailyLimit} used today
                    </p>
                  </div>
                ))}
              </div>
            )}

            {syncRuns.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-medium">Recent Sync Runs</p>
                {syncRuns.slice(0, 5).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between rounded border p-2">
                    <span>
                      {r.providerCode} ({r.country} · {r.industry}) — New: {r.newLeadsCount},
                      Duplicates: {r.duplicatesSkipped}, Failed: {r.failedCount}
                    </span>
                    <Badge variant="outline">{r.status}</Badge>
                  </div>
                ))}
              </div>
            )}

            {syncFailed.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-medium text-destructive">Failed Records</p>
                {syncFailed.map((f) => (
                  <div key={f.id} className="flex items-center justify-between rounded border border-destructive/30 p-2">
                    <span>
                      {f.companyName} ({f.domain ?? 'no domain'}): {f.errorMessage}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRetryFailedSync(f.id)}
                    >
                      Retry
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
