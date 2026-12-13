import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export interface DistributionItem {
  label: string;
  count: number;
  percentage: number;
}

interface DistributionCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  emptyText: string;
  items?: DistributionItem[];
  loading?: boolean;
}

export function DistributionCard({
  title,
  description,
  icon: Icon,
  emptyText,
  items = [],
  loading = false,
}: DistributionCardProps) {
  return (
    <Card className="transition-all duration-200 hover:border-primary/20">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border bg-muted/50 text-muted-foreground">
            <Icon className="h-4 w-4" />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-5/6" />
            <Skeleton className="h-7 w-4/6" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
            <p className="text-sm font-medium">No distribution data</p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">{emptyText}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{item.label}</span>
                  <span className="text-muted-foreground">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
