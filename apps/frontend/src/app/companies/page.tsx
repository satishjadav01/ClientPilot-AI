'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BUSINESS_CATEGORIES,
  SUPPORTED_COUNTRIES,
  type CompanyListItem,
} from '@clientpilot/shared';
import { Building2, Download, Search } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { EmptyState } from '@/components/dashboard/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const LEAD_STATUSES = [
  'NEW',
  'ENRICHING',
  'QUALIFIED',
  'CONTACTED',
  'RESPONDED',
  'DISQUALIFIED',
  'ARCHIVED',
];

export default function CompaniesPage() {
  const { authFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [industry, setIndustry] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<CompanyListItem[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (country) params.set('country', country);
        if (industry) params.set('industry', industry);
        if (businessCategory) params.set('businessCategory', businessCategory);
        if (status) params.set('status', status);

        const res = await authFetch(`/api/companies?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = (await res.json()) as { data?: { items?: CompanyListItem[] } };
        if (active) setItems(json.data?.items ?? []);
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    const timer = setTimeout(() => void load(), 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, country, industry, businessCategory, status, authFetch]);

  async function handleExportCsv() {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (country) params.set('country', country);
    if (industry) params.set('industry', industry);
    if (businessCategory) params.set('businessCategory', businessCategory);
    if (status) params.set('status', status);

    const res = await authFetch(`/api/companies/export?${params.toString()}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clientpilot-companies.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DashboardShell
      title="Companies"
      subtitle="Firmographic profiles, headquarters, and digital footprint for target accounts"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search companies..."
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>

            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            >
              <option value="">All Countries</option>
              {SUPPORTED_COUNTRIES.map((c) => (
                <option key={c.code} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <input
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="Filter industry..."
              className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            />

            <select
              value={businessCategory}
              onChange={(e) => setBusinessCategory(e.target.value)}
              className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            >
              <option value="">All Business Types</option>
              {BUSINESS_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            >
              <option value="">All Lead Statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <Button variant="outline" size="sm" onClick={() => void handleExportCsv()} className="gap-1.5">
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>

        {loading ? (
          <Card>
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No companies indexed yet"
            description="Run a discovery campaign or add a manual lead to build enriched company profiles."
            actionLabel="Discover Clients"
            actionHref="/discover-clients"
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Indexed Companies ({items.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2.5 font-medium">Company</th>
                    <th className="pb-2.5 font-medium">Category</th>
                    <th className="pb-2.5 font-medium">Domain</th>
                    <th className="pb-2.5 font-medium">Industry</th>
                    <th className="pb-2.5 font-medium">Location</th>
                    <th className="pb-2.5 font-medium">Contacts</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((company) => (
                    <tr key={company.id} className="hover:bg-muted/40">
                      <td className="py-3 font-medium">
                        <Link href={`/companies/${company.id}`} className="text-primary hover:underline">
                          {company.name}
                        </Link>
                      </td>
                      <td className="py-3">
                        <Badge variant="outline">{company.businessCategory}</Badge>
                      </td>
                      <td className="py-3 text-muted-foreground">{company.domain}</td>
                      <td className="py-3 text-muted-foreground">{company.industry}</td>
                      <td className="py-3 text-muted-foreground">
                        {company.city ? `${company.city}, ${company.country}` : company.country}
                      </td>
                      <td className="py-3 text-muted-foreground">{company._count?.contacts ?? 0}</td>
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
