'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { SUPPORTED_COUNTRIES, type RecentLeadSummary } from '@clientpilot/shared';
import { Archive, Download, Loader2, Plus, Search, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { EmptyState } from '@/components/dashboard/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function AllLeadsPage() {
  const { authFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<RecentLeadSummary[]>([]);
  const [showManualForm, setShowManualForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [industry, setIndustry] = useState('');
  const [country, setCountry] = useState(SUPPORTED_COUNTRIES[0]?.name ?? 'India');
  const [city, setCity] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/leads?search=${encodeURIComponent(search)}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as { data?: { items?: RecentLeadSummary[] } };
      setItems(json.data?.items ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [search, authFetch]);

  useEffect(() => {
    const timer = setTimeout(() => void loadLeads(), 200);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormMsg(null);
    try {
      const res = await authFetch('/api/leads/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          websiteUrl: websiteUrl.trim(),
          industry: industry.trim(),
          country,
          city: city.trim() || undefined,
          contactName: contactName.trim() || undefined,
          contactEmail: contactEmail.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setFormMsg(json.error ?? 'Failed to add manual lead.');
      } else {
        setShowManualForm(false);
        setCompanyName('');
        setWebsiteUrl('');
        setIndustry('');
        setCity('');
        setContactName('');
        setContactEmail('');
        void loadLeads();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: string) {
    const res = await authFetch(`/api/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ARCHIVED' }),
    });
    if (res.ok) void loadLeads();
  }

  async function handleDelete(id: string) {
    const res = await authFetch(`/api/leads/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) void loadLeads();
  }

  async function handleExportCsv() {
    const res = await authFetch(`/api/leads/export?search=${encodeURIComponent(search)}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clientpilot-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DashboardShell
      title="All Leads"
      subtitle="Unified directory of discovered prospects, enrichment status, and scores"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-2 rounded-lg border bg-card px-3 py-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter leads by company, domain, country, or industry..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExportCsv()}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button size="sm" onClick={() => setShowManualForm((v) => !v)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add Manual Lead
            </Button>
          </div>
        </div>

        {showManualForm ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Manual Lead</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateManual(e)} className="grid gap-4 sm:grid-cols-3">
                <input
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Company name *"
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                />
                <input
                  required
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://company.com *"
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                />
                <input
                  required
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Industry *"
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                />
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City (optional)"
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                />
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Contact name (optional)"
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Contact email (optional)"
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                />
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save Manual Lead
                  </Button>
                  {formMsg ? <span className="text-xs text-destructive">{formMsg}</span> : null}
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {loading ? (
          <Card>
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No leads in your pipeline yet"
            description="Discovered prospects or manual leads will appear here with verified emails and AI scores."
            actionLabel="Discover Clients"
            actionHref="/discover-clients"
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Discovered Leads ({items.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2.5 font-medium">Company</th>
                    <th className="pb-2.5 font-medium">Industry</th>
                    <th className="pb-2.5 font-medium">Country</th>
                    <th className="pb-2.5 font-medium">Email</th>
                    <th className="pb-2.5 font-medium">Score</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((lead) => (
                    <tr key={lead.id} className="hover:bg-muted/40">
                      <td className="py-3 font-medium">
                        <Link href={`/leads/${lead.id}`} className="text-primary hover:underline">
                          {lead.companyName}
                        </Link>
                      </td>
                      <td className="py-3 text-muted-foreground">{lead.industry}</td>
                      <td className="py-3 text-muted-foreground">{lead.country}</td>
                      <td className="py-3 text-muted-foreground">{lead.email ?? '—'}</td>
                      <td className="py-3">{lead.score ?? '—'}</td>
                      <td className="py-3">
                        <Badge variant="outline">{lead.status}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleArchive(lead.id)}
                            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                            title="Archive lead"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(lead.id)}
                            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
                            title="Delete lead"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardShell>
  );
}
