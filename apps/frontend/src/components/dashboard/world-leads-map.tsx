'use client';

import { useEffect, useState } from 'react';
import { SUPPORTED_COUNTRIES, type CountryLeadStat } from '@clientpilot/shared';
import { Globe2 } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function projectCoord(lat: number, lng: number) {
  const x = ((lng + 180) / 360) * 800;
  const y = ((90 - lat) / 180) * 400;
  return { x, y };
}

export function WorldLeadsMap() {
  const { authFetch } = useAuth();
  const [stats, setStats] = useState<CountryLeadStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await authFetch('/api/discovery/stats/countries', { cache: 'no-store' });
        if (res.ok) {
          const json = (await res.json()) as { data?: CountryLeadStat[] };
          if (active) setStats(json.data ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [authFetch]);

  const statByName = new Map(stats.map((s) => [s.country.toLowerCase(), s]));
  const totalLeads = stats.reduce((acc, s) => acc + s.totalLeads, 0);
  const activeStat = selectedCountry ? statByName.get(selectedCountry.toLowerCase()) : undefined;

  return (
    <Card className="transition-all duration-200 hover:border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe2 className="h-4 w-4 text-primary" />
            Worldwide Discovery Map
          </CardTitle>
          <CardDescription className="text-xs">
            Real geographic distribution of discovered leads across target markets
          </CardDescription>
        </div>
        <Badge variant="outline">{totalLeads} Total Leads</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <Skeleton className="h-64 w-full rounded-lg" />
        ) : (
          <>
            <div className="relative overflow-hidden rounded-lg border bg-muted/20 p-2">
              <svg
                viewBox="0 0 800 400"
                className="h-60 w-full select-none sm:h-72"
                role="img"
                aria-label="World map of discovered leads by country"
              >
                {/* Equirectangular Graticule Grid */}
                <g className="stroke-border/50" strokeWidth="0.7" strokeDasharray="3 3">
                  <line x1="0" y1="200" x2="800" y2="200" />
                  <line x1="0" y1="100" x2="800" y2="100" />
                  <line x1="0" y1="300" x2="800" y2="300" />
                  <line x1="400" y1="0" x2="400" y2="400" />
                  <line x1="200" y1="0" x2="200" y2="400" />
                  <line x1="600" y1="0" x2="600" y2="400" />
                </g>

                {/* Real Country Centroid Markers */}
                {SUPPORTED_COUNTRIES.map((country) => {
                  const { x, y } = projectCoord(country.lat, country.lng);
                  const stat = statByName.get(country.name.toLowerCase());
                  const hasLeads = Boolean(stat && stat.totalLeads > 0);
                  const radius = hasLeads ? Math.min(18, 7 + Math.sqrt(stat!.totalLeads) * 2) : 5;
                  const isSelected =
                    selectedCountry?.toLowerCase() === country.name.toLowerCase();

                  return (
                    <g
                      key={country.code}
                      className="cursor-pointer"
                      onClick={() => setSelectedCountry(country.name)}
                    >
                      {hasLeads ? (
                        <circle
                          cx={x}
                          cy={y}
                          r={radius + 5}
                          className="fill-primary/20 animate-pulse"
                        />
                      ) : null}
                      <circle
                        cx={x}
                        cy={y}
                        r={radius}
                        className={
                          hasLeads
                            ? 'fill-primary stroke-background'
                            : isSelected
                              ? 'fill-foreground stroke-background'
                              : 'fill-muted-foreground/50 stroke-background hover:fill-primary/70'
                        }
                        strokeWidth="1.5"
                      />
                      <text
                        x={x}
                        y={y + radius + 11}
                        textAnchor="middle"
                        className="fill-muted-foreground text-[9px] font-medium"
                      >
                        {country.code}
                        {hasLeads ? ` (${stat!.totalLeads})` : ''}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {totalLeads === 0 ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                  <span className="rounded-full border bg-card/90 px-3 py-1 text-[11px] text-muted-foreground shadow-sm">
                    Click any market marker or run discovery to populate country lead counts
                  </span>
                </div>
              ) : null}
            </div>

            {selectedCountry ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-4 py-2.5 text-xs">
                <div>
                  <span className="font-semibold">{selectedCountry}</span>
                  <span className="ml-2 text-muted-foreground">
                    Companies: {activeStat?.companiesCount ?? 0} · Leads: {activeStat?.totalLeads ?? 0} ·
                    Qualified: {activeStat?.qualifiedLeads ?? 0}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCountry(null)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
