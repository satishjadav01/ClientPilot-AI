'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  LeadScoreHistoryDTO,
  LeadScoreItemDTO,
  LeadScoringWeightsDTO,
} from '@clientpilot/shared';
import {
  CheckCircle2,
  Gauge,
  History,
  RefreshCw,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { EmptyState } from '@/components/dashboard/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const DEFAULT_WEIGHTS: LeadScoringWeightsDTO = {
  relevantDevelopmentRequirement: 25,
  activeProjectOrHiring: 20,
  businessAndServiceFit: 20,
  validOfficialWebsite: 10,
  verifiedBusinessEmail: 10,
  availableBusinessPhone: 5,
  recentOpportunitySignal: 10,
};

function priorityBadgeVariant(category: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (category === 'HIGH_PRIORITY') return 'default';
  if (category === 'MEDIUM_PRIORITY') return 'secondary';
  if (category === 'RESEARCH_REQUIRED') return 'destructive';
  return 'outline';
}

export default function LeadScoringPage() {
  const { authFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [minScore, setMinScore] = useState('');
  const [maxScore, setMaxScore] = useState('');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<LeadScoreItemDTO[]>([]);
  const [weights, setWeights] = useState<LeadScoringWeightsDTO>(DEFAULT_WEIGHTS);
  const [showWeights, setShowWeights] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [selectedLeadScore, setSelectedLeadScore] = useState<LeadScoreItemDTO | null>(null);
  const [history, setHistory] = useState<LeadScoreHistoryDTO[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (priorityFilter) params.set('priorityCategory', priorityFilter);
      if (minScore !== '') params.set('minScore', minScore);
      if (maxScore !== '') params.set('maxScore', maxScore);

      const [scoresRes, weightsRes] = await Promise.all([
        authFetch(`/api/lead-scoring?${params.toString()}`, { cache: 'no-store' }),
        authFetch('/api/lead-scoring/weights', { cache: 'no-store' }),
      ]);

      const scoresJson = (await scoresRes.json()) as { data?: { items?: LeadScoreItemDTO[] } };
      const weightsJson = (await weightsRes.json()) as { data?: LeadScoringWeightsDTO };

      setItems(scoresJson.data?.items ?? []);
      if (weightsJson.data) setWeights(weightsJson.data);
    } finally {
      setLoading(false);
    }
  }, [search, priorityFilter, minScore, maxScore, authFetch]);

  useEffect(() => {
    const timer = setTimeout(() => void loadData(), 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  const weightSum =
    weights.relevantDevelopmentRequirement +
    weights.activeProjectOrHiring +
    weights.businessAndServiceFit +
    weights.validOfficialWebsite +
    weights.verifiedBusinessEmail +
    weights.availableBusinessPhone +
    weights.recentOpportunitySignal;

  async function handleSaveWeights(e: React.FormEvent) {
    e.preventDefault();
    if (weightSum !== 100) {
      setBanner(`Weights must sum to 100 (currently ${weightSum}).`);
      return;
    }
    setSavingWeights(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/lead-scoring/weights', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(weights),
      });
      if (res.ok) {
        setBanner('Scoring weights updated. Click Recalculate All to apply to existing leads.');
        setShowWeights(false);
      } else {
        setBanner('Failed to update scoring weights.');
      }
    } finally {
      setSavingWeights(false);
    }
  }

  async function handleRecalculateAll() {
    setRecalculating(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/lead-scoring/recalculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: 100 }),
      });
      const json = (await res.json()) as { data?: { recalculatedCount?: number } };
      setBanner(`Recalculated scores for ${json.data?.recalculatedCount ?? 0} lead(s).`);
      await loadData();
    } finally {
      setRecalculating(false);
    }
  }

  async function handleRecalculateOne(leadId: string) {
    setBanner(null);
    const res = await authFetch(`/api/lead-scoring/leads/${encodeURIComponent(leadId)}/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      setBanner('Lead score recalculated.');
      await loadData();
      if (selectedLeadScore?.leadId === leadId) {
        await openBreakdown(selectedLeadScore);
      }
    }
  }

  async function openBreakdown(item: LeadScoreItemDTO) {
    setSelectedLeadScore(item);
    const res = await authFetch(
      `/api/lead-scoring/leads/${encodeURIComponent(item.leadId)}/history`,
      { cache: 'no-store' }
    );
    const json = (await res.json()) as { data?: { items?: LeadScoreHistoryDTO[] } };
    setHistory(json.data?.items ?? []);
  }

  const highCount = items.filter((i) => i.priorityCategory === 'HIGH_PRIORITY').length;
  const medCount = items.filter((i) => i.priorityCategory === 'MEDIUM_PRIORITY').length;
  const lowCount = items.filter((i) => i.priorityCategory === 'LOW_PRIORITY').length;
  const researchCount = items.filter((i) => i.priorityCategory === 'RESEARCH_REQUIRED').length;

  return (
    <DashboardShell
      title="Lead Scoring Engine"
      subtitle="Transparent 0–100 lead quality scoring with configurable weights and history"
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">High Priority (80–100)</p>
              <p className="text-2xl font-semibold text-emerald-500">{highCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Medium Priority (60–79)</p>
              <p className="text-2xl font-semibold">{medCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Low Priority (40–59)</p>
              <p className="text-2xl font-semibold">{lowCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Research Required (&lt;40)</p>
              <p className="text-2xl font-semibold text-amber-500">{researchCount}</p>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, domain, industry..."
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
              aria-label="Filter by priority category"
            >
              <option value="">All Categories</option>
              <option value="HIGH_PRIORITY">High priority (80–100)</option>
              <option value="MEDIUM_PRIORITY">Medium priority (60–79)</option>
              <option value="LOW_PRIORITY">Low priority (40–59)</option>
              <option value="RESEARCH_REQUIRED">Research required (&lt;40)</option>
            </select>

            <input
              type="number"
              min={0}
              max={100}
              value={minScore}
              onChange={(e) => setMinScore(e.target.value)}
              placeholder="Min score (0–100)"
              className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            />

            <input
              type="number"
              min={0}
              max={100}
              value={maxScore}
              onChange={(e) => setMaxScore(e.target.value)}
              placeholder="Max score (0–100)"
              className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowWeights((v) => !v)}>
              <Settings2 className="mr-1.5 h-4 w-4" />
              Weights
            </Button>
            <Button size="sm" disabled={recalculating} onClick={() => void handleRecalculateAll()}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              {recalculating ? 'Recalculating...' : 'Recalculate All'}
            </Button>
          </div>
        </div>

        {showWeights && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Configurable Scoring Weights (Sum: {weightSum}/100)
              </CardTitle>
              <CardDescription>
                Weights must total 100. Missing data always receives 0 points.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleSaveWeights(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                {(
                  [
                    ['relevantDevelopmentRequirement', 'Relevant Dev Requirement'],
                    ['activeProjectOrHiring', 'Active Project / Hiring'],
                    ['businessAndServiceFit', 'Business & Service Fit'],
                    ['validOfficialWebsite', 'Valid Official Website'],
                    ['verifiedBusinessEmail', 'Verified Business Email'],
                    ['availableBusinessPhone', 'Available Business Phone'],
                    ['recentOpportunitySignal', 'Recent Opportunity Signal'],
                  ] as Array<[keyof LeadScoringWeightsDTO, string]>
                ).map(([key, label]) => (
                  <label key={key} className="space-y-1">
                    <span className="text-muted-foreground">{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weights[key]}
                      onChange={(e) =>
                        setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) || 0 }))
                      }
                      className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
                    />
                  </label>
                ))}
                <div className="flex items-end">
                  <Button type="submit" size="sm" disabled={savingWeights || weightSum !== 100}>
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    {savingWeights ? 'Saving...' : 'Save Weights'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {banner && (
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {banner}
          </div>
        )}

        {loading ? (
          <Card>
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Gauge}
            title="No scored leads yet"
            description="Click Recalculate All above to score discovered leads transparently from observed company, contact, and audit data."
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Scored Leads ({items.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2.5 font-medium">Company</th>
                    <th className="pb-2.5 font-medium">Industry / Country</th>
                    <th className="pb-2.5 font-medium">Score</th>
                    <th className="pb-2.5 font-medium">Category</th>
                    <th className="pb-2.5 font-medium">Scored At</th>
                    <th className="pb-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/40">
                      <td className="py-3 font-medium">
                        <Link
                          href={`/companies/${item.companyId}`}
                          className="text-primary hover:underline"
                        >
                          {item.companyName}
                        </Link>
                        <div className="text-xs text-muted-foreground">{item.domain}</div>
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {item.industry} · {item.country}
                      </td>
                      <td className="py-3 font-semibold">{item.overallScore}/100</td>
                      <td className="py-3">
                        <Badge variant={priorityBadgeVariant(item.priorityCategory)}>
                          {item.priorityLabel}
                        </Badge>
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {new Date(item.scoredAt).toLocaleString()}
                      </td>
                      <td className="space-x-1 whitespace-nowrap py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void openBreakdown(item)}
                        >
                          Breakdown
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleRecalculateOne(item.leadId)}
                        >
                          Recalculate
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                Note: Lead scores measure lead quality and technical fit from observed public data;
                they do not represent confirmed purchase intent.
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {selectedLeadScore && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setSelectedLeadScore(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="flex h-full w-full max-w-xl flex-col border-l bg-background shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2 className="text-base font-semibold">
                  Score Breakdown — {selectedLeadScore.companyName}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {selectedLeadScore.overallScore}/100 · {selectedLeadScore.priorityLabel}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedLeadScore(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              <div className="rounded-lg border bg-muted/40 p-3">
                <p className="font-medium">Lead Quality vs Purchase Intent</p>
                <p className="mt-0.5 text-muted-foreground">
                  {selectedLeadScore.qualityDisclaimer}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Factor Breakdown
                </h3>
                {selectedLeadScore.breakdown.map((b) => (
                  <div key={b.key} className="rounded-lg border bg-card p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{b.label}</span>
                      <Badge variant={b.earnedPoints > 0 ? 'default' : 'outline'}>
                        {b.earnedPoints} / {b.maxPoints} pts
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">{b.explanation}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-muted-foreground">
                  <History className="h-3.5 w-3.5" /> Scoring History ({history.length})
                </h3>
                {history.length === 0 ? (
                  <p className="text-muted-foreground">No historical runs recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {history.map((h) => (
                      <div key={h.id} className="rounded-lg border bg-card p-2.5 flex justify-between">
                        <span>
                          {h.overallScore}/100 ({h.priorityCategory})
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(h.scoredAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
