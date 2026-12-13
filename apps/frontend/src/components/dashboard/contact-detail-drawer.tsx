'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import type { ContactDetailDTO } from '@clientpilot/shared';
import {
  Building2,
  ExternalLink,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface ContactDetailDrawerProps {
  contact: ContactDetailDTO | null;
  loading: boolean;
  open: boolean;
  verifying: boolean;
  canDelete: boolean;
  onClose: () => void;
  onVerify: (contactId: string, force?: boolean) => void;
  onDelete: (contactId: string) => void;
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'VERIFIED') return 'default';
  if (status === 'INVALID') return 'destructive';
  if (status === 'RISKY') return 'secondary';
  return 'outline';
}

export function ContactDetailDrawer({
  contact,
  loading,
  open,
  verifying,
  canDelete,
  onClose,
  onVerify,
  onDelete,
}: ContactDetailDrawerProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Contact details"
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l bg-background shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">Contact Details</h2>
            <p className="text-xs text-muted-foreground">
              Verification history, company relationship, and source metadata
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close drawer">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : !contact ? (
            <p className="text-sm text-muted-foreground">Contact could not be loaded.</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{contact.displayName}</h3>
                  <p className="text-sm text-muted-foreground">
                    {contact.jobTitle ?? 'Decision Maker'}
                    {contact.department ? ` · ${contact.department}` : ''}
                  </p>
                </div>
                <Badge variant={statusVariant(contact.verificationStatus)}>
                  {contact.verificationStatus}
                </Badge>
              </div>

              <div className="rounded-lg border bg-card p-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="h-4 w-4" /> Email
                  </span>
                  <span className="font-medium break-all">
                    {contact.businessEmail ?? '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="h-4 w-4" /> Phone
                  </span>
                  <span className="font-medium">
                    {contact.phoneFormatted ?? contact.workPhone ?? '—'}
                    {contact.phoneCountryCode ? ` (${contact.phoneCountryCode})` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Email Type</span>
                  <Badge variant="secondary">{contact.emailType ?? 'GENERAL'}</Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Source URL</span>
                  {contact.sourceUrl ? (
                    <a
                      href={contact.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline max-w-[260px] truncate"
                    >
                      {contact.sourceUrl}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span>—</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Provider</span>
                  <span>{contact.providerCode ?? 'manual'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Verification Source</span>
                  <span>{contact.verificationSource ?? '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Verified At</span>
                  <span>
                    {contact.verifiedAt ? new Date(contact.verifiedAt).toLocaleString() : '—'}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border bg-card p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5" /> Company Relationship
                  </span>
                  <Link
                    href={`/companies/${contact.company.id}`}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    View Company
                  </Link>
                </div>
                <p className="text-sm font-semibold">{contact.company.name}</p>
                <p className="text-xs text-muted-foreground">
                  {contact.company.domain}
                  {contact.company.country ? ` · ${contact.company.country}` : ''}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Verification History ({contact.verifications.length})
                  </h4>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={verifying}
                      onClick={() => onVerify(contact.id, false)}
                    >
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                      {verifying ? 'Checking...' : 'Verify'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={verifying}
                      onClick={() => onVerify(contact.id, true)}
                      title="Force re-verification bypassing cache"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {contact.verifications.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                    No verification checks recorded yet for this contact.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {contact.verifications.map((v) => (
                      <div key={v.id} className="rounded-lg border bg-card p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">
                            {v.targetType} · {v.source}
                          </span>
                          <Badge variant={statusVariant(v.status)}>{v.status}</Badge>
                        </div>
                        <p className="text-muted-foreground">{v.reason ?? v.method}</p>
                        <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-muted-foreground">
                          {v.targetType === 'EMAIL' ? (
                            <>
                              <span>MX: {v.mxValid ? 'Valid' : 'No'}</span>
                              <span>Disposable: {v.disposable ? 'Yes' : 'No'}</span>
                              <span>Role-based: {v.roleBased ? 'Yes' : 'No'}</span>
                            </>
                          ) : (
                            <>
                              <span>Format: {v.phoneFormatValid ? 'Valid' : 'No'}</span>
                              <span>Country: {v.phoneCountryValid ? 'Valid' : 'No'}</span>
                            </>
                          )}
                          <span>Attempts: {v.attempts}</span>
                          <span>{new Date(v.checkedAt).toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {contact && canDelete && (
          <div className="flex items-center justify-between border-t px-5 py-3">
            <span className="text-xs text-muted-foreground">Admin action</span>
            <Button
              size="sm"
              variant="outline"
              className="border-destructive/40 text-destructive hover:bg-destructive/10"
              onClick={() => onDelete(contact.id)}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete Contact
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
