import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { OverviewView } from '@/components/dashboard/overview-view';

export default function HomePage() {
  return (
    <DashboardShell
      title="Overview"
      subtitle="Worldwide AI-powered client discovery and lead generation"
    >
      <OverviewView />
    </DashboardShell>
  );
}
