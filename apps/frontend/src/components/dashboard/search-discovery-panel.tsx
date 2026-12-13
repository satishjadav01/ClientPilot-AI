'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  SEARCH_CATEGORIES,
  type SearchCategory,
  type SearchHistoryItem,
  type SearchProviderInfo,
  type SearchResultDTO,
} from '@clientpilot/shared';
import { ExternalLink, History, Loader2, Search } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function SearchDiscoveryPanel() {
  const { authFetch } = useAuth();
  const [providers, setProviders] = useState<SearchProviderInfo[]>([]);
  const [category, setCategory] = useState<SearchCategory>('HIRING_NEXTJS');
  const [provider, setProvider] = useState<string>('google_cse');
  const [keywords, setKeywords] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [searching, setSearching] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [results, setResults] = useState<SearchResultDTO[]>([]);
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [provRes, resRes, histRes] = await Promise.all([
        authFetch('/api/search/providers'),
        authFetch('/api/search/results?limit=15'),
        authFetch('/api/search/history?limit=10'),
      ]);

      if (provRes.ok) {
        const json = (await provRes.json()) as {
          data?: { providers?: SearchProviderInfo[] };
        };
        const list = json.data?.providers ?? [];
        setProviders(list);
        const configured = list.find((p) => p.configured);
        if (configured) setProvider(configured.code);
      }
      if (resRes.ok) {
        const json = (await resRes.json()) as { data?: { items?: SearchResultDTO[] } };
        setResults(json.data?.items ?? []);
      }
      if (histRes.ok) {
        const json = (await histRes.json()) as { data?: { items?: SearchHistoryItem[] } };
        setHistory(json.data?.items ?? []);
      }
    } finally {
      setLoadingData(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setFeedback(null);

    try {
      const res = await authFetch('/api/search/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          provider,
          keywords: keywords.trim() || undefined,
          country: country.trim() || undefined,
          city: city.trim() || undefined,
          limit: 10,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: { insertedCount: number; duplicatesSkipped: number };
      };
      if (!res.ok || !json.success) {
        setFeedback({ type: 'error', text: json.error ?? 'Search execution failed.' });
      } else {
        setFeedback({
          type: 'success',
          text: `Stored ${json.data?.insertedCount ?? 0} new results (${json.data?.duplicatesSkipped ?? 0} duplicates skipped).`,
        });
        void loadData();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Failed to reach search API.' });
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4 text-primary" />
            Search Engine Discovery (Official APIs)
          </CardTitle>
          <CardDescription className="text-xs">
            Discover companies needing web development services using authorized search provider APIs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSearch(e)} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Search Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SearchCategory)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              >
                {SEARCH_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Search Provider</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              >
                {providers.length === 0 ? (
                  <option value="google_cse">Google Custom Search JSON API</option>
                ) : (
                  providers.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name} {p.configured ? '(Configured)' : '(Key Missing)'}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Keywords (optional)</label>
              <input
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="e.g. fintech startup redesign"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Country</label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="US / DE"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Berlin"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2 lg:col-span-4">
              {feedback ? (
                <p
                  className={`text-xs ${
                    feedback.type === 'success' ? 'text-emerald-500' : 'text-destructive'
                  }`}
                >
                  {feedback.text}
                </p>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Duplicate URLs are automatically skipped via SHA-256 deduplication.
                </span>
              )}
              <Button type="submit" size="sm" disabled={searching} className="gap-2">
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {searching ? 'Searching...' : 'Run Authorized Search'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Stored Search Results ({results.length})</CardTitle>
            <CardDescription className="text-xs">
              Deduplicated prospects with original source URLs
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingData ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-10 text-center">
                <p className="text-sm font-medium">No search results stored yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Configure a search provider API key in <code>.env</code> and run a search above.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {results.map((item) => (
                  <div key={item.id} className="rounded-lg border p-3.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                      >
                        {item.title}
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                      <Badge variant="outline" className="text-[10px]">
                        {item.providerCode}
                      </Badge>
                    </div>
                    {item.snippet ? (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {item.snippet}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span>{item.domain ?? item.sourceUrl}</span>
                      {item.country ? <span>· {item.country}</span> : null}
                      {item.city ? <span>({item.city})</span> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-primary" />
              Search History
            </CardTitle>
            <CardDescription className="text-xs">Recent executed queries</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingData ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : history.length === 0 ? (
              <p className="text-xs text-muted-foreground">No search queries executed yet.</p>
            ) : (
              <div className="space-y-2.5">
                {history.map((h) => (
                  <div key={h.id} className="rounded-lg border p-3 text-xs">
                    <p className="truncate font-medium">{h.queryText}</p>
                    <div className="mt-1 flex items-center justify-between text-muted-foreground">
                      <span>{h.providerCode ?? 'api'}</span>
                      <span>{h.resultCount} stored</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
