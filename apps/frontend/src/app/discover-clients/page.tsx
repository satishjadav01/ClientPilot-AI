'use client';

import { useCallback, useEffect, useState } from 'react';
import type { DiscoveryJobItem } from '@clientpilot/shared';
import { Compass, Loader2, Play } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { CompanyDiscoveryPanel } from '@/components/dashboard/company-discovery-panel';
import { FreelanceOpportunitiesPanel } from '@/components/dashboard/freelance-opportunities-panel';
import { SearchDiscoveryPanel } from '@/components/dashboard/search-discovery-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function DiscoverClientsPage() {
  const { authFetch } = useAuth();
  const [title, setTitle] = useState('');
  const [countries, setCountries] = useState('');
  const [industries, setIndustries] = useState('');
  const [keywords, setKeywords] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [jobs, setJobs] = useState<DiscoveryJobItem[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  const loadJobs = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const res = await authFetch('/api/jobs', { cache: 'no-store' });
      const json = (await res.json()) as { data?: DiscoveryJobItem[] };
      setJobs(json.data ?? []);
    } catch {
      setJobs([]);
    } finally {
      setLoadingJobs(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const targetCountries = countries
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const targetIndustries = industries
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const keywordList = keywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await authFetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          targetCountries,
          targetIndustries,
          keywords: keywordList,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };

      if (!res.ok || !json.success) {
        setFeedback({
          type: 'error',
          text: json.error ?? 'Failed to queue discovery job.',
        });
      } else {
        setFeedback({
          type: 'success',
          text: 'Discovery job queued in PostgreSQL & BullMQ.',
        });
        setTitle('');
        setCountries('');
        setIndustries('');
        setKeywords('');
        void loadJobs();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error while queuing discovery job.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DashboardShell
      title="Discover Clients"
      subtitle="Search global markets by industry, geography, and intent signals"
    >
      <div className="space-y-6">
        <CompanyDiscoveryPanel />
        <FreelanceOpportunitiesPanel />
        <SearchDiscoveryPanel />
        <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Compass className="h-4 w-4 text-primary" />
              New Discovery Job
            </CardTitle>
            <CardDescription className="text-xs">
              Define your Ideal Customer Profile to queue a BullMQ discovery job.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Campaign Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. DACH SaaS Agencies"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Target Countries (comma-separated)</label>
                <input
                  required
                  value={countries}
                  onChange={(e) => setCountries(e.target.value)}
                  placeholder="e.g. United States, Germany, UK"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Target Industries (comma-separated)</label>
                <input
                  required
                  value={industries}
                  onChange={(e) => setIndustries(e.target.value)}
                  placeholder="e.g. FinTech, B2B SaaS, E-commerce"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Keywords (optional)</label>
                <input
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="e.g. Series A, Shopify Plus, AI"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              {feedback ? (
                <p
                  className={`text-xs ${
                    feedback.type === 'success' ? 'text-emerald-500' : 'text-destructive'
                  }`}
                >
                  {feedback.text}
                </p>
              ) : null}

              <Button type="submit" disabled={submitting} className="w-full gap-2">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {submitting ? 'Queuing Job...' : 'Start Discovery Job'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">Discovery Job History</CardTitle>
            <CardDescription className="text-xs">
              Live BullMQ &amp; PostgreSQL job execution status
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingJobs ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : jobs.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-12 text-center">
                <p className="text-sm font-medium">No discovery jobs queued yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Submit the form on the left to enqueue your first client discovery job.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {job.requirement?.title ?? 'Discovery Job'}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {job.requirement?.targetCountries.join(', ') ?? 'Global'} ·{' '}
                        {job.requirement?.targetIndustries.join(', ') ?? 'All industries'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-muted-foreground">
                        Found: {job.totalFound}
                      </span>
                      <Badge variant="outline">{job.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
