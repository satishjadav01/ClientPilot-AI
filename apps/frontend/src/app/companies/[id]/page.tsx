'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { CompanyDetailDTO } from '@clientpilot/shared';
import {
  Archive,
  ArrowLeft,
  Building2,
  Edit3,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const { authFetch } = useAuth();
  const [company, setCompany] = useState<CompanyDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [emailProvider, setEmailProvider] = useState<'contact_page' | 'hunter' | 'apollo'>('contact_page');
  const [discoveringEmails, setDiscoveringEmails] = useState(false);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [phoneProvider, setPhoneProvider] = useState<'contact_page' | 'osm' | 'google_places'>('contact_page');
  const [discoveringPhones, setDiscoveringPhones] = useState(false);

  const [editName, setEditName] = useState('');
  const [editIndustry, setEditIndustry] = useState('');
  const [editSize, setEditSize] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLinkedin, setEditLinkedin] = useState('');

  const loadCompany = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/companies/${encodeURIComponent(params.id)}`);
      const json = (await res.json()) as {
        success?: boolean;
        data?: CompanyDetailDTO;
        error?: string;
      };
      if (res.ok && json.success && json.data) {
        setCompany(json.data);
        setEditName(json.data.name);
        setEditIndustry(json.data.industry);
        setEditSize(json.data.employeeRange ?? '');
        setEditDescription(json.data.description ?? '');
        setEditEmail(json.data.publicEmail ?? '');
        setEditPhone(json.data.publicPhone ?? '');
        setEditLinkedin(json.data.linkedinUrl ?? '');
      } else {
        setError(json.error ?? 'Company not found.');
      }
    } catch {
      setError('Failed to load company profile.');
    } finally {
      setLoading(false);
    }
  }, [params.id, authFetch]);

  useEffect(() => {
    void loadCompany();
  }, [loadCompany]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch(`/api/companies/${encodeURIComponent(params.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          industry: editIndustry.trim(),
          employeeRange: editSize.trim() || undefined,
          description: editDescription.trim() || undefined,
          publicEmail: editEmail.trim() || '',
          publicPhone: editPhone.trim() || undefined,
          linkedinUrl: editLinkedin.trim() || '',
        }),
      });
      if (res.ok) {
        setEditing(false);
        void loadCompany();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveLead(leadId: string) {
    const res = await authFetch(`/api/leads/${encodeURIComponent(leadId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ARCHIVED' }),
    });
    if (res.ok) void loadCompany();
  }

  async function handleDeleteLead(leadId: string) {
    const res = await authFetch(`/api/leads/${encodeURIComponent(leadId)}`, {
      method: 'DELETE',
    });
    if (res.ok) void loadCompany();
  }

  async function handleDiscoverEmails() {
    setDiscoveringEmails(true);
    setEmailMsg(null);
    try {
      const res = await authFetch('/api/email-discovery/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: params.id, provider: emailProvider }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: { foundCount: number; createdCount: number };
      };
      if (!res.ok || !json.success) {
        setEmailMsg(json.error ?? 'Email discovery failed.');
      } else {
        setEmailMsg(
          `Found ${json.data?.foundCount ?? 0} public emails (${json.data?.createdCount ?? 0} new saved).`
        );
        void loadCompany();
      }
    } finally {
      setDiscoveringEmails(false);
    }
  }

  async function handleDiscoverPhones() {
    setDiscoveringPhones(true);
    setEmailMsg(null);
    try {
      const res = await authFetch('/api/phone-discovery/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: params.id, provider: phoneProvider }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: { foundCount: number; createdCount: number };
      };
      if (!res.ok || !json.success) {
        setEmailMsg(json.error ?? 'Phone discovery failed.');
      } else {
        setEmailMsg(
          `Found ${json.data?.foundCount ?? 0} public phones (${json.data?.createdCount ?? 0} new saved).`
        );
        void loadCompany();
      }
    } finally {
      setDiscoveringPhones(false);
    }
  }

  const latestAudit = company?.websiteAudits?.[0];
  const latestScore = company?.leadScores?.[0];
  const primaryLead = company?.leads?.[0];

  return (
    <DashboardShell
      title={company?.name ?? 'Company Profile'}
      subtitle={company?.domain ?? 'Company firmographics, discovery provenance, and leads'}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/companies">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Companies
            </Button>
          </Link>
          {company ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditing((v) => !v)}
              className="gap-1.5"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editing ? 'Cancel Edit' : 'Edit Company'}
            </Button>
          ) : null}
        </div>

        {loading ? (
          <Card>
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
        ) : error || !company ? (
          <Card>
            <CardContent className="p-6 text-sm text-destructive">
              {error ?? 'Company not found.'}
            </CardContent>
          </Card>
        ) : (
          <>
            {editing ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Edit Company Information</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => void handleSaveEdit(e)} className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Company Name</label>
                      <input
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Industry</label>
                      <input
                        required
                        value={editIndustry}
                        onChange={(e) => setEditIndustry(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Company Size</label>
                      <input
                        value={editSize}
                        onChange={(e) => setEditSize(e.target.value)}
                        placeholder="e.g. 11-50 employees"
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Public Email</label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Public Phone</label>
                      <input
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">LinkedIn URL</label>
                      <input
                        type="url"
                        value={editLinkedin}
                        onChange={(e) => setEditLinkedin(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-medium">Business Description</label>
                      <textarea
                        rows={3}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button type="submit" size="sm" disabled={saving} className="gap-2">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        Save Changes
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <Building2 className="h-5 w-5 text-primary" />
                      {company.name}
                    </CardTitle>
                    <CardDescription className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1">
                        <Globe className="h-3.5 w-3.5" />
                        {company.domain}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {[company.city, company.state, company.country].filter(Boolean).join(', ')}
                      </span>
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{company.businessCategory}</Badge>
                    <Badge variant="secondary">{company.industry}</Badge>
                    <Badge variant={primaryLead ? 'default' : 'outline'}>
                      Status: {primaryLead?.status ?? 'UNASSIGNED'}
                    </Badge>
                    <Badge variant="outline">
                      Lead Score: {latestScore ? `${latestScore.overallScore}/100` : 'Not scored'}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 text-sm">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Business Description</p>
                  <p className="mt-1 text-sm">
                    {company.description || 'Not provided (missing in public source).'}
                  </p>
                </div>

                <div className="grid gap-4 rounded-lg border bg-muted/20 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="font-medium text-muted-foreground">Official Website</p>
                    <a
                      href={company.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      {company.websiteUrl}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Company Size</p>
                    <p className="mt-1">{company.employeeRange || 'Not disclosed'}</p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Public Contact Info</p>
                    <p className="mt-1">
                      {company.publicEmail || 'Email missing'} ·{' '}
                      {company.publicPhone || 'Phone missing'}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">LinkedIn &amp; Socials</p>
                    {company.linkedinUrl ? (
                      <a
                        href={company.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        LinkedIn Profile
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <p className="mt-1 text-muted-foreground">Not linked yet</p>
                    )}
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Discovery Source</p>
                    <p className="mt-1">
                      {company.providerCode || primaryLead?.source?.name || 'Unknown source'}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Discovery Date</p>
                    <p className="mt-1">{new Date(company.discoveredAt).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Website Status</p>
                    <p className="mt-1">
                      {latestAudit
                        ? `HTTP ${latestAudit.httpStatus ?? 'N/A'} · SSL ${latestAudit.sslValid ? 'Valid' : 'Invalid'} · SEO ${latestAudit.seoScore ?? 'N/A'}`
                        : 'Not audited yet'}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Source URL</p>
                    {company.sourceUrl ? (
                      <a
                        href={company.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        Open Source
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <p className="mt-1 text-muted-foreground">Not recorded</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border p-3.5 text-xs">
                    <p className="font-semibold">AI Analysis</p>
                    <p className="mt-1.5 text-muted-foreground">
                      {latestScore?.rationale ?? 'No AI analysis generated for this company yet.'}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3.5 text-xs">
                    <p className="font-semibold">Identified Development Opportunities</p>
                    {company.developmentOpportunities && company.developmentOpportunities.length > 0 ? (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
                        {company.developmentOpportunities.map((op) => (
                          <li key={op}>{op}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1.5 text-muted-foreground">
                        None confirmed yet (run Website Audit or AI Analysis to detect opportunities).
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Lead Records ({company.leads.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {company.leads.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No leads linked yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {company.leads.map((lead) => (
                        <div key={lead.id} className="rounded-lg border p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">{lead.clientLabel}</Badge>
                              <Badge variant="secondary">{lead.status}</Badge>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleArchiveLead(lead.id)}
                                className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                                title="Archive lead"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteLead(lead.id)}
                                className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
                                title="Delete lead"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="mt-2 text-muted-foreground">
                            {lead.evidenceSummary ||
                              'Labeled as Potential Client (no confirmed development need evidence yet).'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                  <CardTitle className="text-base">
                    Related Contacts ({company.contacts.length})
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={emailProvider}
                      onChange={(e) =>
                        setEmailProvider(e.target.value as 'contact_page' | 'hunter' | 'apollo')
                      }
                      className="rounded-md border bg-background px-2 py-1 text-xs"
                    >
                      <option value="contact_page">Contact-Page Email</option>
                      <option value="hunter">Hunter.io</option>
                      <option value="apollo">Apollo.io</option>
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={discoveringEmails}
                      onClick={() => void handleDiscoverEmails()}
                    >
                      {discoveringEmails ? 'Scanning...' : 'Discover Emails'}
                    </Button>

                    <select
                      value={phoneProvider}
                      onChange={(e) =>
                        setPhoneProvider(e.target.value as 'contact_page' | 'osm' | 'google_places')
                      }
                      className="rounded-md border bg-background px-2 py-1 text-xs"
                    >
                      <option value="contact_page">Website Phone</option>
                      <option value="osm">OSM Directory</option>
                      <option value="google_places">Google Places</option>
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={discoveringPhones}
                      onClick={() => void handleDiscoverPhones()}
                    >
                      {discoveringPhones ? 'Scanning...' : 'Discover Phones'}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {emailMsg ? <p className="text-xs text-muted-foreground">{emailMsg}</p> : null}
                  {company.contacts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No contacts discovered yet. Run Discover Emails above to scan public sources.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {company.contacts.map((c) => (
                        <div
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"
                        >
                          <div>
                            <p className="font-medium">{c.displayName}</p>
                            <p className="text-muted-foreground">
                              {c.jobTitle ?? 'Role unverified'} ·{' '}
                              {c.businessEmail ?? c.phoneFormatted ?? c.workPhone ?? 'No contact info'}
                              {c.phoneCountryCode ? ` (${c.phoneCountryCode})` : ''}
                            </p>
                            {c.sourceUrl ? (
                              <a
                                href={c.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                              >
                                Source ({c.providerCode ?? 'public'})
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {c.emailType ? <Badge variant="secondary">{c.emailType}</Badge> : null}
                            <Badge variant="outline">{c.verificationStatus}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
