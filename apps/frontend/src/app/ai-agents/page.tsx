'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  AgentConfigDTO,
  AgentExecutionDTO,
  AgentOrchestrationStatsDTO,
  CompanyListItem,
  SpecializedAgentType,
} from '@clientpilot/shared';
import {
  Activity,
  Bot,
  CheckCircle2,
  Coins,
  Cpu,
  Play,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function execBadgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'SUCCEEDED') return 'default';
  if (status === 'FAILED') return 'destructive';
  return 'outline';
}

export default function AiAgentsPage() {
  const { authFetch } = useAuth();
  const [loading, setLoading] = useState(true);
  const [configs, setConfigs] = useState<AgentConfigDTO[]>([]);
  const [executions, setExecutions] = useState<AgentExecutionDTO[]>([]);
  const [stats, setStats] = useState<AgentOrchestrationStatsDTO | null>(null);
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);

  const [selectedAgent, setSelectedAgent] = useState<SpecializedAgentType>('DISCOVERY_AGENT');
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [mode, setMode] = useState<'sync' | 'queue'>('sync');
  const [running, setRunning] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [selectedExecution, setSelectedExecution] = useState<AgentExecutionDTO | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, execRes, statsRes, cmpRes] = await Promise.all([
        authFetch('/api/agents/configs', { cache: 'no-store' }),
        authFetch('/api/agents/executions?limit=30', { cache: 'no-store' }),
        authFetch('/api/agents/stats', { cache: 'no-store' }),
        authFetch('/api/companies?limit=50', { cache: 'no-store' }),
      ]);

      const cfgJson = (await cfgRes.json()) as { data?: { items?: AgentConfigDTO[] } };
      const execJson = (await execRes.json()) as { data?: { items?: AgentExecutionDTO[] } };
      const statsJson = (await statsRes.json()) as { data?: AgentOrchestrationStatsDTO };
      const cmpJson = (await cmpRes.json()) as { data?: { items?: CompanyListItem[] } };

      setConfigs(cfgJson.data?.items ?? []);
      setExecutions(execJson.data?.items ?? []);
      setStats(statsJson.data ?? null);
      const cmpItems = cmpJson.data?.items ?? [];
      setCompanies(cmpItems);
      if (!selectedCompanyId && cmpItems.length > 0) {
        setSelectedCompanyId(cmpItems[0]!.id);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch, selectedCompanyId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleToggleAgent(cfg: AgentConfigDTO) {
    setBanner(null);
    const res = await authFetch(`/api/agents/configs/${encodeURIComponent(cfg.agentType)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !cfg.enabled }),
    });
    if (res.ok) {
      setBanner(`${cfg.displayName} ${!cfg.enabled ? 'enabled' : 'disabled'}.`);
      await loadAll();
    }
  }

  async function handleRunAgent(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/agents/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentType: selectedAgent,
          ...(selectedCompanyId ? { companyId: selectedCompanyId } : {}),
          mode,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: AgentExecutionDTO;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setBanner(json.error ?? 'Failed to execute agent.');
      } else {
        setBanner(
          `Agent ${selectedAgent} finished with status: ${json.data?.status ?? 'PENDING'}`
        );
        await loadAll();
      }
    } finally {
      setRunning(false);
    }
  }

  return (
    <DashboardShell
      title="AI Agent Orchestration"
      subtitle="8 specialized agents powered by BullMQ, FastAPI, and OpenAI with token/cost tracking"
    >
      <div className="space-y-5">
        {stats && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Enabled Agents</p>
                  <p className="text-2xl font-semibold">
                    {stats.enabledAgents}/{stats.totalAgents}
                  </p>
                </div>
                <Bot className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total Executions</p>
                  <p className="text-2xl font-semibold">{stats.totalExecutions}</p>
                </div>
                <Activity className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Succeeded / Failed</p>
                  <p className="text-2xl font-semibold">
                    {stats.succeededExecutions} / {stats.failedExecutions}
                  </p>
                </div>
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total Tokens</p>
                  <p className="text-2xl font-semibold">{stats.totalTokens.toLocaleString()}</p>
                </div>
                <Cpu className="h-5 w-5 text-amber-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Estimated Cost</p>
                  <p className="text-2xl font-semibold">
                    ${stats.totalEstimatedCostUsd.toFixed(4)}
                  </p>
                </div>
                <Coins className="h-5 w-5 text-emerald-500" />
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run Specialized Agent</CardTitle>
            <CardDescription>
              Execute synchronously or dispatch to the BullMQ agent-orchestration queue using real
              collected records
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={(e) => void handleRunAgent(e)} className="grid gap-3 md:grid-cols-4">
              <select
                value={selectedAgent}
                onChange={(e) => setSelectedAgent(e.target.value as SpecializedAgentType)}
                className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                aria-label="Select specialized agent"
              >
                {configs.map((c) => (
                  <option key={c.agentType} value={c.agentType}>
                    {c.displayName} {!c.enabled ? '(Disabled)' : ''}
                  </option>
                ))}
              </select>

              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                aria-label="Select target company"
              >
                <option value="">No specific company (general)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.domain})
                  </option>
                ))}
              </select>

              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'sync' | 'queue')}
                className="rounded-lg border bg-card px-3 py-2 text-sm outline-none"
                aria-label="Execution mode"
              >
                <option value="sync">Run Now (Sync FastAPI)</option>
                <option value="queue">Enqueue via BullMQ</option>
              </select>

              <Button type="submit" disabled={running}>
                <Play className="mr-2 h-4 w-4" />
                {running ? 'Running...' : 'Execute Agent'}
              </Button>
            </form>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              Guardrails active: agents use real collected data, flag uncertainty, and cannot send
              emails or make external commitments.
            </div>
          </CardContent>
        </Card>

        {banner && (
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {banner}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Specialized Agent Controls ({configs.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {configs.map((cfg) => (
                  <div key={cfg.agentType} className="rounded-lg border p-3.5 text-xs space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{cfg.displayName}</p>
                        <p className="text-[11px] text-muted-foreground">{cfg.model}</p>
                      </div>
                      <Badge variant={cfg.enabled ? 'default' : 'outline'}>
                        {cfg.enabled ? 'Enabled' : 'Disabled'}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">{cfg.description}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-muted-foreground">
                        Retries: {cfg.maxRetries} · Temp: {cfg.temperature}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleAgent(cfg)}
                      >
                        {cfg.enabled ? 'Disable' : 'Enable'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Execution History & Error Logs ({executions.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {executions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No agent executions recorded yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2.5 font-medium">Agent</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">Model</th>
                    <th className="pb-2.5 font-medium">Attempts</th>
                    <th className="pb-2.5 font-medium">Tokens</th>
                    <th className="pb-2.5 font-medium">Cost</th>
                    <th className="pb-2.5 font-medium">Duration</th>
                    <th className="pb-2.5 font-medium">Error / Notes</th>
                    <th className="pb-2.5 text-right font-medium">Output</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {executions.map((ex) => (
                    <tr key={ex.id} className="hover:bg-muted/40">
                      <td className="py-3 font-medium">{ex.agentName}</td>
                      <td className="py-3">
                        <Badge variant={execBadgeVariant(ex.status)}>{ex.status}</Badge>
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {ex.modelUsed ?? '—'}
                      </td>
                      <td className="py-3 text-xs">{ex.attempts}</td>
                      <td className="py-3 text-xs">{ex.totalTokens}</td>
                      <td className="py-3 text-xs">${ex.estimatedCostUsd.toFixed(5)}</td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {ex.durationMs != null ? `${ex.durationMs}ms` : '—'}
                      </td>
                      <td className="max-w-[200px] truncate py-3 text-xs text-destructive">
                        {ex.errorMessage ? (
                          <span className="inline-flex items-center gap-1">
                            <XCircle className="h-3 w-3 shrink-0" />
                            {ex.errorMessage}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedExecution(ex)}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {selectedExecution && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">
                Structured JSON Output — {selectedExecution.agentName}
              </CardTitle>
              <Button size="sm" variant="ghost" onClick={() => setSelectedExecution(null)}>
                Close
              </Button>
            </CardHeader>
            <CardContent>
              <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs">
                {JSON.stringify(selectedExecution.outputSummary ?? {}, null, 2)}
              </pre>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardShell>
  );
}
