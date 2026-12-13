import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <Card className={cn('border-dashed', className)}>
      <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border bg-muted/60 text-primary shadow-sm">
          <Icon className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold tracking-tight">{title}</h3>
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{description}</p>

        {actionLabel && actionHref ? (
          <Link href={actionHref} className="mt-5">
            <Button size="sm">{actionLabel}</Button>
          </Link>
        ) : actionLabel && onAction ? (
          <Button size="sm" onClick={onAction} className="mt-5">
            {actionLabel}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
