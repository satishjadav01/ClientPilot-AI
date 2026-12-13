import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface DiscoveryPoint {
  label: string;
  count: number;
}

interface ChartCardProps {
  title: string;
  description: string;
  data?: DiscoveryPoint[];
  loading?: boolean;
}

export function ChartCard({
  title,
  description,
  data = [],
  loading = false,
}: ChartCardProps) {
  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <Card className="transition-all duration-200 hover:border-primary/20">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
          <span className="rounded-md border bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            Last 14 days
          </span>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3 pt-2">
            <Skeleton className="h-44 w-full rounded-lg" />
            <div className="flex justify-between">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-3 w-12" />
            </div>
          </div>
        ) : data.length === 0 ? (
          <div className="relative flex h-52 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border bg-card text-muted-foreground">
              <BarChart3 className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium">No discovery activity recorded yet</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Daily lead discovery volume will appear here once your first job runs.
            </p>
          </div>
        ) : (
          <div className="flex h-52 items-end gap-2 pt-4">
            {data.map((point) => {
              const heightPct = Math.max(Math.round((point.count / maxCount) * 100), 4);
              return (
                <div key={point.label} className="flex flex-1 flex-col items-center gap-1.5">
                  <div className="flex h-40 w-full items-end">
                    <div
                      className="w-full rounded-t-md bg-primary/80 transition-all duration-300 hover:bg-primary"
                      style={{ height: `${heightPct}%` }}
                      title={`${point.label}: ${point.count}`}
                    />
                  </div>
                  <span className="truncate text-[10px] text-muted-foreground">{point.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
