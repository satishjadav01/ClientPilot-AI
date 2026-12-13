'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  BUSINESS_CATEGORIES,
  SUPPORTED_COUNTRIES,
  type BusinessCategory,
  type SearchKeywordDTO,
} from '@clientpilot/shared';
import { Building2, Loader2, Plus, Tag, Trash2 } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function CompanyDiscoveryPanel() {
  const { authFetch } = useAuth();
  const [keyword, setKeyword] = useState('');
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>('SMALL_BUSINESS');
  const [country, setCountry] = useState(SUPPORTED_COUNTRIES[0]?.name ?? 'India');
  const [stateName, setStateName] = useState('');
  const [city, setCity] = useState('');
  const [industry, setIndustry] = useState('');
  const [provider, setProvider] = useState<
    'osm' | 'google_places' | 'google_cse' | 'bing_search' | 'brave_search'
  >('osm');
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [keywords, setKeywords] = useState<SearchKeywordDTO[]>([]);

  const selectedCountryObj = SUPPORTED_COUNTRIES.find((c) => c.name === country);
  const availableStates = selectedCountryObj?.states ?? [];
  const selectedStateObj = availableStates.find((s) => s.name === stateName);
  const availableCities = selectedStateObj?.cities ?? [];

  const loadKeywords = useCallback(async () => {
    try {
      const res = await authFetch('/api/discovery/keywords');
      if (res.ok) {
        const json = (await res.json()) as { data?: SearchKeywordDTO[] };
        setKeywords(json.data ?? []);
      }
    } catch {
      // Ignore when offline
    }
  }, [authFetch]);

  useEffect(() => {
    void loadKeywords();
  }, [loadKeywords]);

  async function handleRunDiscovery(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setFeedback(null);

    try {
      const res = await authFetch('/api/discovery/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: keyword.trim(),
          businessCategory,
          country,
          state: stateName || undefined,
          city: city || undefined,
          industry: industry.trim(),
          provider,
          limit: 10,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: { totalFound: number; totalCreated: number; totalDuplicates: number };
      };
      if (!res.ok || !json.success) {
        setFeedback({ type: 'error', text: json.error ?? 'Company discovery failed.' });
      } else {
        setFeedback({
          type: 'success',
          text: `Discovered ${json.data?.totalFound ?? 0} businesses in ${country} (${json.data?.totalCreated ?? 0} new saved, ${json.data?.totalDuplicates ?? 0} duplicates skipped).`,
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Discovery service unreachable.' });
    } finally {
      setRunning(false);
    }
  }

  async function handleSaveKeyword() {
    if (!keyword.trim()) return;
    const res = await authFetch('/api/discovery/keywords', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keyword: keyword.trim(),
        businessCategory,
        country,
        city: city || undefined,
        industry: industry.trim() || undefined,
      }),
    });
    if (res.ok) void loadKeywords();
  }

  async function handleDeleteKeyword(id: string) {
    const res = await authFetch(`/api/discovery/keywords/${id}`, { method: 'DELETE' });
    if (res.ok) void loadKeywords();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4 text-primary" />
            Worldwide Location-Based Company Discovery
          </CardTitle>
          <CardDescription className="text-xs">
            Select target country, state/region, city, industry, and business category.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleRunDiscovery(e)} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Business Category</label>
              <select
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value as BusinessCategory)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              >
                {BUSINESS_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Data Provider</label>
              <select
                value={provider}
                onChange={(e) =>
                  setProvider(
                    e.target.value as
                      | 'osm'
                      | 'google_places'
                      | 'google_cse'
                      | 'bing_search'
                      | 'brave_search'
                  )
                }
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="osm">OpenStreetMap Places (Public API)</option>
                <option value="google_places">Google Places API (Authorized)</option>
                <option value="google_cse">Google Custom Search JSON API</option>
                <option value="bing_search">Bing Web Search API</option>
                <option value="brave_search">Brave Search API</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Target Country</label>
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setStateName('');
                  setCity('');
                }}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              >
                {SUPPORTED_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.name}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">State / Region</label>
                <select
                  value={stateName}
                  onChange={(e) => {
                    setStateName(e.target.value);
                    setCity('');
                  }}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="">All States</option>
                  {availableStates.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="">All Cities</option>
                  {availableCities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Search Keyword</label>
              <input
                required
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="e.g. dental clinic, boutique hotel"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Target Industry</label>
              <input
                required
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="e.g. Healthcare, Hospitality, SaaS"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleSaveKeyword()}
                disabled={!keyword.trim()}
                className="gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Keyword
              </Button>

              <Button type="submit" size="sm" disabled={running} className="gap-2">
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {running ? 'Discovering Companies...' : 'Discover Companies'}
              </Button>
            </div>

            {feedback ? (
              <p
                className={`text-xs sm:col-span-2 ${
                  feedback.type === 'success' ? 'text-emerald-500' : 'text-destructive'
                }`}
              >
                {feedback.text}
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Tag className="h-4 w-4 text-primary" />
            Search Keyword Manager
          </CardTitle>
          <CardDescription className="text-xs">
            Saved targeting keywords for quick reuse
          </CardDescription>
        </CardHeader>
        <CardContent>
          {keywords.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No saved keywords yet. Enter a keyword on the left and click Save Keyword.
            </p>
          ) : (
            <div className="space-y-2">
              {keywords.map((kw) => (
                <div
                  key={kw.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setKeyword(kw.keyword);
                      if (kw.country) setCountry(kw.country);
                      if (kw.city) setCity(kw.city);
                      if (kw.industry) setIndustry(kw.industry);
                      if (kw.businessCategory) setBusinessCategory(kw.businessCategory);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate font-medium hover:text-primary">{kw.keyword}</p>
                    <div className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                      {kw.country ? <Badge variant="outline">{kw.country}</Badge> : null}
                      {kw.industry ? <span>{kw.industry}</span> : null}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteKeyword(kw.id)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
                    title="Delete keyword"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
