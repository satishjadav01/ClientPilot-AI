import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export interface RecentLeadItem {
  id: string;
  companyName: string;
  country: string;
  industry: string;
  email?: string;
  score?: number;
  status: string;
}

interface RecentLeadsCardProps {
  leads?: RecentLeadItem[];
  loading?: boolean;
}

export function RecentLeadsCard({ leads = [], loading = false }: RecentLeadsCardProps) {
  return (
    <Card className="transition-all duration-200 hover:border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="text-base">Recent Leads</CardTitle>
          <CardDescription className="text-xs">
            Latest prospects discovered and enriched across global markets
          </CardDescription>
        </div>
        <Link href="/all-leads">
          <Button variant="ghost" size="sm" className="gap-1 text-xs">
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : leads.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 py-10 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border bg-card text-muted-foreground">
              <Users className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium">No leads discovered yet</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Start a client discovery job to see companies, verified contacts, and AI scores here.
            </p>
            <Link href="/discover-clients" className="mt-4">
              <Button size="sm" variant="outline">
                Discover Clients
              </Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="pb-2.5 font-medium">Company</th>
                  <th className="pb-2.5 font-medium">Industry</th>
                  <th className="pb-2.5 font-medium">Country</th>
                  <th className="pb-2.5 font-medium">Email</th>
                  <th className="pb-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {leads.map((lead) => (
                  <tr key={lead.id} className="transition-colors hover:bg-muted/40">
                    <td className="py-3 font-medium">{lead.companyName}</td>
                    <td className="py-3 text-muted-foreground">{lead.industry}</td>
                    <td className="py-3 text-muted-foreground">{lead.country}</td>
                    <td className="py-3 text-muted-foreground">{lead.email ?? '—'}</td>
                    <td className="py-3">
                      <Badge variant="outline">{lead.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
