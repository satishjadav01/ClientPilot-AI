'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  SUPPORTED_COUNTRIES,
  type ContactDashboardMetrics,
  type ContactDetailDTO,
  type ContactListItem,
} from '@clientpilot/shared';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Contact,
  Download,
  ExternalLink,
  Mail,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { ContactDetailDrawer } from '@/components/dashboard/contact-detail-drawer';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { EmptyState } from '@/components/dashboard/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function statusBadgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'VERIFIED') return 'default';
  if (status === 'INVALID') return 'destructive';
  if (status === 'RISKY') return 'secondary';
  return 'outline';
}

export default function ContactsPage() {
  const { authFetch, user } = useAuth();
  const [search, setSearch] = useState('');
  const [emailFilter, setEmailFilter] = useState('');
  const [phoneFilter, setPhoneFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ContactListItem[]>([]);
  const [metrics, setMetrics] = useState<ContactDashboardMetrics | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [verifyingIds, setVerifyingIds] = useState<Record<string, boolean>>({});
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [activeContact, setActiveContact] = useState<ContactDetailDTO | null>(null);

  const canDelete = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const buildFilterParams = useCallback(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (emailFilter === 'has_email') params.set('hasEmail', 'true');
    if (emailFilter === 'no_email') params.set('hasEmail', 'false');
    if (
      emailFilter === 'GENERAL' ||
      emailFilter === 'SALES' ||
      emailFilter === 'SUPPORT' ||
      emailFilter === 'BUSINESS' ||
      emailFilter === 'PROFESSIONAL'
    ) {
      params.set('emailType', emailFilter);
    }
    if (phoneFilter === 'has_phone') params.set('hasPhone', 'true');
    if (phoneFilter === 'no_phone') params.set('hasPhone', 'false');
    if (countryFilter) params.set('country', countryFilter);
    if (statusFilter) params.set('verificationStatus', statusFilter);
    return params;
  }, [search, emailFilter, phoneFilter, countryFilter, statusFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildFilterParams();
      params.set('page', String(page));
      params.set('limit', String(limit));

      const [contactsRes, metricsRes] = await Promise.all([
        authFetch(`/api/contacts?${params.toString()}`, { cache: 'no-store' }),
        authFetch('/api/contacts/dashboard-metrics', { cache: 'no-store' }),
      ]);

      const contactsJson = (await contactsRes.json()) as {
        data?: { items?: ContactListItem[]; total?: number; totalPages?: number };
      };
      const metricsJson = (await metricsRes.json()) as { data?: ContactDashboardMetrics };

      setItems(contactsJson.data?.items ?? []);
      setTotal(contactsJson.data?.total ?? 0);
      setTotalPages(Math.max(1, contactsJson.data?.totalPages ?? 1));
      setMetrics(metricsJson.data ?? null);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams, page, limit, authFetch]);

  useEffect(() => {
    const timer = setTimeout(() => void loadData(), 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function openContactDrawer(contactId: string) {
    setDrawerOpen(true);
    setDrawerLoading(true);
    try {
      const res = await authFetch(`/api/contacts/${contactId}`, { cache: 'no-store' });
      const json = (await res.json()) as { data?: ContactDetailDTO };
      setActiveContact(json.data ?? null);
    } catch {
      setActiveContact(null);
    } finally {
      setDrawerLoading(false);
    }
  }

  async function handleVerifyOne(contactId: string, force = false) {
    setVerifyingIds((prev) => ({ ...prev, [contactId]: true }));
    setBannerMessage(null);
    try {
      const res = await authFetch(`/api/contact-verification/contacts/${contactId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType: 'BOTH', force }),
      });
      const json = (await res.json()) as {
        data?: { status?: string; skipped?: boolean; reason?: string | null };
      };
      if (json.data?.skipped && json.data.reason === 'RECENTLY_VERIFIED') {
        setBannerMessage('Skipped repeated verification: contact was verified recently.');
      } else if (json.data?.status) {
        setBannerMessage(`Verification completed with status: ${json.data.status}`);
      }
      await loadData();
      if (drawerOpen && activeContact?.id === contactId) {
        await openContactDrawer(contactId);
      }
    } finally {
      setVerifyingIds((prev) => ({ ...prev, [contactId]: false }));
    }
  }

  async function handleBulkVerify() {
    setBulkRunning(true);
    setBannerMessage(null);
    try {
      const payload =
        selectedIds.length > 0
          ? { contactIds: selectedIds, onlyUnverified: false, force: false }
          : { onlyUnverified: true, limit: 50, force: false };

      const res = await authFetch('/api/contact-verification/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: { processedCount?: number; skippedCount?: number };
      };
      if (json.data) {
        setBannerMessage(
          `Bulk verification finished: ${json.data.processedCount ?? 0} verified, ${json.data.skippedCount ?? 0} skipped.`
        );
      }
      setSelectedIds([]);
      await loadData();
    } finally {
      setBulkRunning(false);
    }
  }

  async function handleExportCsv() {
    const params = buildFilterParams();
    const res = await authFetch(`/api/contacts/export?${params.toString()}`);
    if (!res.ok) {
      setBannerMessage('Failed to export contacts CSV.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clientpilot-contacts.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteContact(contactId: string) {
    const res = await authFetch(`/api/contacts/${contactId}`, { method: 'DELETE' });
    if (res.ok) {
      setDrawerOpen(false);
      setActiveContact(null);
      setBannerMessage('Contact deleted.');
      await loadData();
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(total, page * limit);

  return (
    <DashboardShell
      title="Contact Management"
      subtitle="Business emails, phone numbers, company relationships, and verification status"
    >
      <div className="space-y-4">
        {metrics && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total Discovered Emails</p>
                  <p className="text-2xl font-semibold">{metrics.totalDiscoveredEmails}</p>
                </div>
                <Mail className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Verified Business Emails</p>
                  <p className="text-2xl font-semibold">{metrics.verifiedBusinessEmails}</p>
                </div>
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Unverified Emails</p>
                  <p className="text-2xl font-semibold">{metrics.unverifiedEmails}</p>
                </div>
                <ShieldAlert className="h-5 w-5 text-amber-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Invalid Emails</p>
                  <p className="text-2xl font-semibold">{metrics.invalidEmails}</p>
                </div>
                <XCircle className="h-5 w-5 text-destructive" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total Discovered Phones</p>
                  <p className="text-2xl font-semibold">{metrics.totalDiscoveredPhones}</p>
                </div>
                <Phone className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Verified Phone Records</p>
                  <p className="text-2xl font-semibold">{metrics.verifiedPhoneRecords}</p>
                </div>
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Companies With Contacts</p>
                  <p className="text-2xl font-semibold">{metrics.companiesWithContacts}</p>
                </div>
                <Building2 className="h-5 w-5 text-emerald-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Companies Without Contacts</p>
                  <p className="text-2xl font-semibold">{metrics.companiesWithoutContacts}</p>
                </div>
                <Building2 className="h-5 w-5 text-muted-foreground" />
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 lg:col-span-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, role, email, phone, company..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>

          <select
            value={emailFilter}
            onChange={(e) => {
              setEmailFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            aria-label="Filter by email"
          >
            <option value="">All Emails</option>
            <option value="has_email">Has Email</option>
            <option value="no_email">No Email</option>
            <option value="PROFESSIONAL">Type: Professional</option>
            <option value="BUSINESS">Type: Business</option>
            <option value="SALES">Type: Sales</option>
            <option value="SUPPORT">Type: Support</option>
            <option value="GENERAL">Type: General</option>
          </select>

          <select
            value={phoneFilter}
            onChange={(e) => {
              setPhoneFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            aria-label="Filter by phone"
          >
            <option value="">All Phones</option>
            <option value="has_phone">Has Phone</option>
            <option value="no_phone">No Phone</option>
          </select>

          <select
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            aria-label="Filter by country"
          >
            <option value="">All Countries</option>
            {SUPPORTED_COUNTRIES.map((c) => (
              <option key={c.code} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
            aria-label="Filter by verification status"
          >
            <option value="">All Verification</option>
            <option value="VERIFIED">Verified</option>
            <option value="UNVERIFIED">Unverified</option>
            <option value="RISKY">Risky</option>
            <option value="INVALID">Invalid</option>
            <option value="UNKNOWN">Unknown</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            {total > 0 ? `Showing ${startRow}–${endRow} of ${total} contacts` : '0 contacts'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={bulkRunning} onClick={() => void handleBulkVerify()}>
              <CheckCircle2 className="mr-2 h-4 w-4" />
              {bulkRunning
                ? 'Verifying...'
                : selectedIds.length > 0
                  ? `Verify Selected (${selectedIds.length})`
                  : 'Bulk Verify Unverified'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleExportCsv()}>
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </div>

        {bannerMessage && (
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {bannerMessage}
          </div>
        )}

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
            icon={Contact}
            title="No contacts match your filters"
            description="Adjust your search or filters, or run client discovery and enrichment to populate contacts."
            actionLabel="Discover Clients"
            actionHref="/discover-clients"
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Business Contacts ({total})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-2 font-medium">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === items.length && items.length > 0}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? items.map((c) => c.id) : [])
                        }
                        aria-label="Select all contacts"
                      />
                    </th>
                    <th className="pb-2.5 font-medium">Name</th>
                    <th className="pb-2.5 font-medium">Company</th>
                    <th className="pb-2.5 font-medium">Business Email</th>
                    <th className="pb-2.5 font-medium">Phone</th>
                    <th className="pb-2.5 font-medium">Verification</th>
                    <th className="pb-2.5 font-medium">Source URL</th>
                    <th className="pb-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((contact) => (
                    <tr key={contact.id} className="hover:bg-muted/40">
                      <td className="py-3 pr-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(contact.id)}
                          onChange={() => toggleSelected(contact.id)}
                          aria-label={`Select ${contact.displayName}`}
                        />
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => void openContactDrawer(contact.id)}
                          className="text-left font-medium hover:underline"
                        >
                          {contact.displayName}
                        </button>
                        {contact.jobTitle && (
                          <div className="text-xs text-muted-foreground">{contact.jobTitle}</div>
                        )}
                      </td>
                      <td className="py-3">
                        <Link
                          href={`/companies/${contact.company.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {contact.company.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {contact.company.country ?? contact.phoneCountryCode ?? contact.company.domain}
                        </div>
                      </td>
                      <td className="py-3">
                        <div className="text-muted-foreground">{contact.businessEmail ?? '—'}</div>
                        {contact.businessEmail && (
                          <Badge variant="secondary" className="mt-0.5 text-[10px]">
                            {contact.emailType ?? 'GENERAL'}
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {contact.phoneFormatted ?? contact.workPhone ?? '—'}
                      </td>
                      <td className="py-3">
                        <Badge variant={statusBadgeVariant(contact.verificationStatus)}>
                          {contact.verificationStatus}
                        </Badge>
                        {contact.verificationSource && (
                          <div className="mt-0.5 text-[11px] text-muted-foreground">
                            {contact.verificationSource}
                          </div>
                        )}
                      </td>
                      <td className="py-3 text-xs">
                        {contact.sourceUrl ? (
                          <a
                            href={contact.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline max-w-[160px] truncate"
                            title={contact.sourceUrl}
                          >
                            {contact.providerCode ?? 'source'}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 text-right space-x-1 whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void openContactDrawer(contact.id)}
                        >
                          Details
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={Boolean(verifyingIds[contact.id])}
                          onClick={() => void handleVerifyOne(contact.id)}
                        >
                          {verifyingIds[contact.id] ? 'Checking...' : 'Verify'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Rows per page:</span>
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded border bg-card px-2 py-1 text-xs outline-none"
                    aria-label="Rows per page"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                Note: Email MX/SMTP checks do not guarantee deliverability, and phone format
                validation does not prove number ownership.
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      <ContactDetailDrawer
        contact={activeContact}
        loading={drawerLoading}
        open={drawerOpen}
        verifying={Boolean(activeContact && verifyingIds[activeContact.id])}
        canDelete={canDelete}
        onClose={() => setDrawerOpen(false)}
        onVerify={(id, force) => void handleVerifyOne(id, force)}
        onDelete={(id) => void handleDeleteContact(id)}
      />
    </DashboardShell>
  );
}
