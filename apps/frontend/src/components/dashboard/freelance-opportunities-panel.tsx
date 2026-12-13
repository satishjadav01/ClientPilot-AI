'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_TECHNICAL_SKILLS,
  FREELANCE_CATEGORIES,
  type FreelanceCategory,
  type FreelanceOpportunityDTO,
} from '@clientpilot/shared';
import { Briefcase, ExternalLink, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function FreelanceOpportunitiesPanel() {
  const { authFetch } = useAuth();
  const [category, setCategory] = useState<FreelanceCategory>('NEXT_JS');
  const [platform, setPlatform] = useState<'remotive' | 'arbeitnow' | 'google_cse' | 'bing_search' | 'brave_search'>('remotive');
  const [keywords, setKeywords] = useState('');
  const [skillsInput, setSkillsInput] = useState(DEFAULT_TECHNICAL_SKILLS.join(', '));
  const [discovering, setDiscovering] = useState(false);
  const [savingSkills, setSavingSkills] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [opportunities, setOpportunities] = useState<FreelanceOpportunityDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [skillsRes, oppsRes] = await Promise.all([
        authFetch('/api/freelance/skills'),
        authFetch('/api/freelance/opportunities?limit=15'),
      ]);
      if (skillsRes.ok) {
        const json = (await skillsRes.json()) as { data?: { skills?: string[] } };
        if (json.data?.skills) setSkillsInput(json.data.skills.join(', '));
      }
      if (oppsRes.ok) {
        const json = (await oppsRes.json()) as {
          data?: { items?: FreelanceOpportunityDTO[] };
        };
        setOpportunities(json.data?.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveSkills() {
    setSavingSkills(true);
    setFeedback(null);
    const skills = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const res = await authFetch('/api/freelance/skills', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skills, preferredCategories: [category] }),
      });
      if (res.ok) setFeedback('Technical skills profile saved.');
    } finally {
      setSavingSkills(false);
    }
  }

  async function handleDiscover(e: React.FormEvent) {
    e.preventDefault();
    setDiscovering(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/freelance/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          platform,
          keywords: keywords.trim() || undefined,
          limit: 15,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: { insertedCount: number; duplicatesSkipped: number };
      };
      if (!res.ok || !json.success) {
        setFeedback(json.error ?? 'Discovery failed.');
      } else {
        setFeedback(
          `Imported ${json.data?.insertedCount ?? 0} new opportunities (${json.data?.duplicatesSkipped ?? 0} duplicates skipped).`
        );
        void loadData();
      }
    } finally {
      setDiscovering(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Briefcase className="h-4 w-4 text-primary" />
          Freelance Opportunity Discovery Engine
        </CardTitle>
        <CardDescription className="text-xs">
          Discover public web development projects via authorized APIs and match them against your stack.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2 rounded-lg border bg-muted/20 p-3.5">
          <label className="text-xs font-medium">Your Technical Skills (for Match Scoring)</label>
          <div className="flex flex-wrap gap-2">
            <input
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              className="min-w-[240px] flex-1 rounded-md border bg-background px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingSkills}
              onClick={() => void handleSaveSkills()}
            >
              {savingSkills ? 'Saving...' : 'Save Skills'}
            </Button>
          </div>
        </div>

        <form onSubmit={(e) => void handleDiscover(e)} className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Project Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FreelanceCategory)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
            >
              {FREELANCE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium">Authorized Source Platform</label>
            <select
              value={platform}
              onChange={(e) =>
                setPlatform(
                  e.target.value as
                    | 'remotive'
                    | 'arbeitnow'
                    | 'google_cse'
                    | 'bing_search'
                    | 'brave_search'
                )
              }
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="remotive">Remotive Remote Jobs (Public API)</option>
              <option value="arbeitnow">Arbeitnow Job Board (Public API)</option>
              <option value="google_cse">Google Custom Search API</option>
              <option value="bing_search">Bing Web Search API</option>
              <option value="brave_search">Brave Search API</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium">Keywords (optional)</label>
            <div className="flex gap-2">
              <input
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="e.g. Next.js SaaS dashboard"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              />
              <Button type="submit" size="sm" disabled={discovering} className="shrink-0 gap-1.5">
                {discovering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Discover
              </Button>
            </div>
          </div>
        </form>

        {feedback ? <p className="text-xs text-muted-foreground">{feedback}</p> : null}

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : opportunities.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-10 text-center">
            <p className="text-sm font-medium">No freelance opportunities stored yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click Discover above to fetch public web development projects and score them against your skills.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {opportunities.map((opp) => (
              <div key={opp.id} className="rounded-lg border p-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <a
                      href={opp.projectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                    >
                      {opp.title}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {opp.clientName ?? 'Public Listing'} · {opp.location ?? 'Remote'}
                      {opp.budget ? ` · Budget: ${opp.budget}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={opp.matchScore >= 50 ? 'success' : 'outline'}>
                      Match: {opp.matchScore}%
                    </Badge>
                    <Badge variant="secondary">{opp.sourcePlatform}</Badge>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{opp.description}</p>
                {opp.matchedSkills.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {opp.matchedSkills.map((skill) => (
                      <Badge key={skill} variant="outline" className="text-[10px]">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
