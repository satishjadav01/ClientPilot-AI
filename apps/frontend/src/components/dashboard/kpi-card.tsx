import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface KpiCardProps {
  title: string;
  value: number | string;
  hint: string;
  icon: LucideIcon;
  loading?: boolean;
  className?: string;
}

export function KpiCard({
  title,
  value,
  hint,
  icon: Icon,
  loading = false,
  className,
}: KpiCardProps) {
  return (
    <Card
      className={cn(
        'group relative overflow-hidden transition-all duration-200 hover:border-primary/30 hover:shadow-md',
        className
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <p className="truncate text-xs font-medium text-muted-foreground">{title}</p>
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <p className="text-2xl font-bold tracking-tight text-foreground">{value}</p>
            )}
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-primary transition-colors group-hover:bg-primary/10">
            <Icon className="h-4 w-4" />
          </div>
        </div>

        <div className="mt-3">
          {loading ? (
            <Skeleton className="h-3.5 w-32" />
          ) : (
            <p className="truncate text-xs text-muted-foreground">{hint}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
