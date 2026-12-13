'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { LeadDetailDTO } from '@clientpilot/shared';
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  Lightbulb,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function complexityVariant(c: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (c === 'HIGH') return 'destructive';
  if (c === 'MEDIUM') return 'secondary';
  return 'outline';
}

export default function LeadProfilePage() {
  const params = useParams<{ id: string }>();
  const { authFetch } = useAuth();
  const [lead, setLead] = useState<LeadDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadLead = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/leads/${encodeURIComponent(params.id)}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as { data?: LeadDetailDTO };
      setLead(json.data ?? null);
    } finally {
      setLoading(false);
    }
  }, [params.id, authFetch]);

  useEffect(() => {
    void loadLead();
  }, [loadLead]);

  async function handleGenerateRecommendations() {
    setGenerating(true);
    setMsg(null);
    try {
      const res = await authFetch(
        `/api/leads/${encodeURIComponent(params.id)}/recommendations`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        data?: { generatedCount?: number };
        error?: string;
      };
      if (!res.ok || !json.success) {
        setMsg(json.error ?? 'Failed to generate recommendations.');
      } else {
        setMsg(
          json.data?.generatedCount
            ? `Generated ${json.data.generatedCount} evidence-backed recommendation(s).`
            : 'No recommendations generated yet: run Website Audit or Requirement Detection first to collect supporting evidence.'
        );
        await loadLead();
      }
    } finally {
      setGenerating(false);
    }
  }

  return (
    <DashboardShell
      title={lead ? lead.company.name : 'Lead Profile'}
      subtitle="Lead qualification summary, contacts, and personalized AI client recommendations"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/all-leads"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to All Leads
          </Link>
          {lead && (
            <Link
              href={`/companies/${lead.company.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <Building2 className="h-3.5 w-3.5" /> Open Company Profile
            </Link>
          )}
        </div>

        {loading ? (
          <Card>
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-24 w-full" />
            </CardContent>
          </Card>
        ) : !lead ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Lead not found.
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">{lead.company.name}</CardTitle>
                    <CardDescription>
                      {lead.company.domain} · {lead.industry} · {lead.country}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{lead.status}</Badge>
                    <Badge variant="secondary">
                      Score: {lead.leadScores[0]?.overallScore ?? '—'}/100
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-1">
                <p>
                  Contacts: {lead.contacts.length} discovered (
                  {lead.contacts.filter((c) => c.verificationStatus === 'VERIFIED').length} verified)
                </p>
                {lead.evidenceSummary && <p>Evidence Summary: {lead.evidenceSummary}</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Personalized Client Recommendations ({lead.recommendations?.length ?? 0})
                  </CardTitle>
                  <CardDescription>
                    Grounded strictly in available evidence; no requirements, budgets, or deadlines
                    are invented
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  disabled={generating}
                  onClick={() => void handleGenerateRecommendations()}
                >
                  {generating ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Lightbulb className="mr-1.5 h-3.5 w-3.5" />
                      Generate Recommendations
                    </>
                  )}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
                {!lead.recommendations || lead.recommendations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No recommendations generated yet. Click Generate Recommendations above once
                    website audit or requirement detection evidence is available.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {lead.recommendations.map((rec) => (
                      <div key={rec.id} className="rounded-lg border p-4 text-xs space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{rec.recommendedService}</span>
                          <Badge variant={complexityVariant(rec.estimatedComplexity)}>
                            Complexity: {rec.estimatedComplexity}
                          </Badge>
                        </div>

                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="space-y-1">
                            <p className="font-medium text-foreground">Why Potential Client</p>
                            <p className="text-muted-foreground">{rec.whyPotentialClient}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-medium text-foreground">What Problem May Exist</p>
                            <p className="text-muted-foreground">{rec.potentialProblem}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-medium text-foreground">Proposed Technical Solution</p>
                            <p className="text-muted-foreground">{rec.proposedTechnicalSolution}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-medium text-foreground">
                              Suggested First-Contact Approach
                            </p>
                            <p className="text-muted-foreground">
                              {rec.suggestedFirstContactApproach}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">Relevant Skills:</span>
                          {rec.relevantSkills.map((sk) => (
                            <Badge key={sk} variant="secondary" className="text-[10px]">
                              {sk}
                            </Badge>
                          ))}
                        </div>

                        <div className="rounded-md bg-muted/40 p-2.5 space-y-1">
                          <p className="font-medium text-foreground">Supporting Evidence</p>
                          <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                            {rec.supportingEvidence.map((ev, idx) => (
                              <li key={idx}>{ev}</li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {rec.evidenceUrls.map((u) => (
                              <a
                                key={u}
                                href={u}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                              >
                                {u}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
