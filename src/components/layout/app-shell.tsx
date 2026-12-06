"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  FileSearch,
  LayoutDashboard,
  Mail,
  Menu,
  Send,
  ShieldCheck,
  Sparkles,
  UserCircle,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  implemented: boolean;
}

const SIDEBAR_ITEMS: readonly SidebarNavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    implemented: true,
  },
  {
    label: "My Profile",
    href: "/profile",
    icon: UserCircle,
    implemented: true,
  },
  {
    label: "Discover Startups",
    href: "/discover",
    icon: Compass,
    implemented: true,
  },
  {
    label: "Founder Research",
    href: "/research",
    icon: FileSearch,
    implemented: true,
  },
  {
    label: "Your Matches",
    href: "/matches",
    icon: Sparkles,
    implemented: true,
  },
  {
    label: "Email Studio",
    href: "/emails",
    icon: Mail,
    implemented: true,
  },
  {
    label: "Outreach Tracker",
    href: "/outreach",
    icon: Send,
    implemented: true,
  },
];

interface AppShellProps {
  children: React.ReactNode;
  supabaseConfigured: boolean;
}

function getPageTitle(pathname: string): string {
  if (pathname.startsWith("/discover/")) return "Startup Profile";
  if (pathname.startsWith("/founders/")) return "Founder Profile";
  if (pathname.startsWith("/matches")) return "Your Matches";
  const match = SIDEBAR_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  return match?.label ?? "ReachForge";
}

export function AppShell({ children, supabaseConfigured }: AppShellProps) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  const currentTitle = getPageTitle(pathname);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 px-3 py-4">
      <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        Workspace
      </p>
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "group flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <span className="flex items-center gap-2.5">
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  isActive
                    ? "text-primary-foreground"
                    : "text-muted-foreground group-hover:text-foreground"
                )}
              />
              <span>{item.label}</span>
            </span>
            {!item.implemented && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium",
                  isActive
                    ? "bg-primary-foreground/15 text-primary-foreground"
                    : "bg-surface-subtle text-muted-foreground"
                )}
              >
                Soon
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-sidebar lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-border px-5">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground"
          >
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
              RF
            </span>
            <span>ReachForge</span>
          </Link>
        </div>

        {renderNavLinks()}

        <div className="border-t border-border p-4">
          <div className="rounded-md border border-border bg-surface-subtle p-3 text-xs">
            <p className="font-medium text-foreground">ReachForge Workspace</p>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {supabaseConfigured
                ? "Supabase connected. Curated catalog served via validated seed repository."
                : "Curated Indian startup catalog active. Candidate drafts save locally."}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-foreground/25 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r border-border bg-card shadow-lg">
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <Link
                href="/dashboard"
                className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground"
              >
                <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
                  RF
                </span>
                <span>ReachForge</span>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>
            {renderNavLinks(() => setMobileNavOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="size-4" />
            </Button>
            <h1 className="text-sm font-semibold text-foreground sm:text-base">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={supabaseConfigured ? "verified" : "inferred"}>
              <ShieldCheck className="size-3" />
              <span>
                {supabaseConfigured ? "Supabase Ready" : "Local Draft Mode"}
              </span>
            </Badge>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
