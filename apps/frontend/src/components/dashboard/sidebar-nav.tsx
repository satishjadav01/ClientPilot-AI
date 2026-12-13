'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bot,
  BrainCircuit,
  Building2,
  Compass,
  Contact,
  Gauge,
  Globe,
  LayoutDashboard,
  LogOut,
  Plug,
  Repeat,
  Send,
  Settings,
  Sparkles,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { DASHBOARD_NAV_ITEMS, NAV_GROUPS, type NavItemConfig } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const ICON_MAP: Record<NavItemConfig['iconName'], React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Compass,
  Users,
  Building2,
  Contact,
  Globe,
  BrainCircuit,
  Gauge,
  Send,
  Repeat,
  BarChart3,
  Workflow,
  Bot,
  Plug,
  Settings,
};

interface SidebarNavProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function SidebarNav({ mobileOpen, onCloseMobile }: SidebarNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  async function handleLogout() {
    await logout();
    onCloseMobile();
    router.replace('/login');
  }

  const navContent = (
    <div className="flex h-full flex-col bg-card text-card-foreground">
      <div className="flex h-16 items-center justify-between border-b px-5">
        <Link
          href="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 font-semibold tracking-tight"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none">ClientPilot AI</span>
            <span className="mt-1 text-[11px] font-normal text-muted-foreground">
              Lead Discovery OS
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => {
          const items = DASHBOARD_NAV_ITEMS.filter((item) => item.group === group);
          return (
            <div key={group} className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                {group}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = ICON_MAP[item.iconName];
                  const isActive =
                    item.href === '/'
                      ? pathname === '/'
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.slug}
                      href={item.href}
                      onClick={onCloseMobile}
                      className={cn(
                        'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150',
                        isActive
                          ? 'bg-primary/10 text-primary shadow-sm'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0 transition-colors',
                          isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t p-3">
        <div className="flex items-center justify-between gap-2 rounded-lg border bg-background/60 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium">{user?.displayName ?? 'Workspace User'}</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                {user?.role ?? 'USER'}
              </Badge>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r lg:block">{navContent}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r shadow-xl">
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
