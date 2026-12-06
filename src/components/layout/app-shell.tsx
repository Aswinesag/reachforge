"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Compass,
  FileSearch,
  LayoutDashboard,
  Mail,
  Menu,
  Send,
  Sparkles,
  UserCircle,
  X,
} from "lucide-react";
import { SupabaseAuthControl } from "@/components/auth/supabase-auth-control";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "workspace" | "outreach";
}

const SIDEBAR_ITEMS: readonly SidebarNavItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
    group: "workspace",
  },
  {
    label: "My Profile",
    href: "/profile",
    icon: UserCircle,
    group: "workspace",
  },
  {
    label: "Discover Startups",
    href: "/discover",
    icon: Compass,
    group: "workspace",
  },
  {
    label: "Find Founders",
    href: "/research",
    icon: FileSearch,
    group: "workspace",
  },
  {
    label: "My Matches",
    href: "/matches",
    icon: Sparkles,
    group: "outreach",
  },
  {
    label: "Email Studio",
    href: "/emails",
    icon: Mail,
    group: "outreach",
  },
  {
    label: "Outreach Activity",
    href: "/outreach",
    icon: Send,
    group: "outreach",
  },
];

interface AppShellProps {
  children: React.ReactNode;
  supabaseConfigured: boolean;
}

function getPageContext(pathname: string): { title: string; subtitle: string } {
  if (pathname.startsWith("/discover/")) {
    return {
      title: "Startup Dossier",
      subtitle: "Verified company profile, founders & source citations",
    };
  }
  if (pathname.startsWith("/founders/")) {
    return {
      title: "Founder Dossier",
      subtitle: "Verified background, public links & evidence log",
    };
  }
  if (pathname.startsWith("/matches")) {
    return {
      title: "My Matches",
      subtitle: "Explainable compatibility ranking & coverage",
    };
  }
  if (pathname.startsWith("/emails")) {
    return {
      title: "Email Studio",
      subtitle: "Evidence-grounded drafting & controlled test dispatch",
    };
  }
  if (pathname.startsWith("/outreach")) {
    return {
      title: "Outreach Activity",
      subtitle: "Saved drafts & chronological event ledger",
    };
  }
  if (pathname.startsWith("/profile")) {
    return {
      title: "My Profile",
      subtitle: "Resume extraction, skills & outreach preferences",
    };
  }
  if (pathname.startsWith("/discover")) {
    return {
      title: "Discover Startups",
      subtitle: "Curated Indian startup catalog with cited sources",
    };
  }
  if (pathname.startsWith("/research")) {
    return {
      title: "Find Founders",
      subtitle: "Founder directory, expertise & verification status",
    };
  }
  return {
    title: "Overview",
    subtitle: "Candidate readiness, catalog coverage & recent activity",
  };
}

export function AppShell({ children, supabaseConfigured }: AppShellProps) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  const pageContext = getPageContext(pathname);

  const renderNavGroup = (
    title: string,
    items: readonly SidebarNavItem[],
    onNavigate?: () => void
  ) => (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
        {title}
      </p>
      {items.map((item) => {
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
              "group relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition-all",
              isActive
                ? "border-primary/30 bg-primary/12 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_6px_18px_-10px_rgba(217,119,54,0.45)]"
                : "border-transparent text-muted-foreground hover:border-white/10 hover:bg-white/[0.06] hover:text-foreground"
            )}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2.5 bottom-2.5 w-0.5 rounded-full bg-[#d97736]/90"
              />
            )}
            <Icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                isActive
                  ? "text-[#f59e56]"
                  : "text-muted-foreground group-hover:text-foreground"
              )}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav
      aria-label="Main navigation"
      className="flex flex-1 flex-col gap-5 px-3 py-5"
    >
      {renderNavGroup(
        "Discovery",
        SIDEBAR_ITEMS.filter((i) => i.group === "workspace"),
        onNavigate
      )}
      {renderNavGroup(
        "Outreach",
        SIDEBAR_ITEMS.filter((i) => i.group === "outreach"),
        onNavigate
      )}
    </nav>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="glass-nav hidden w-64 shrink-0 flex-col border-r lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Link
            href="/"
            className="group flex items-center gap-2.5 text-foreground"
          >
            <span className="btn-primary-accent flex size-8 items-center justify-center rounded-xl text-xs font-semibold tracking-wide">
              RF
            </span>
            <div className="leading-tight">
              <span className="font-editorial block text-lg font-medium tracking-tight text-foreground">
                ReachForge
              </span>
              <span className="block text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                Founder Intelligence
              </span>
            </div>
          </Link>
        </div>

        {renderNavLinks()}

        <div className="border-t border-white/10 p-4">
          <div className="glass-subtle p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-foreground">Workspace Trust</p>
              <span className="size-1.5 rounded-full bg-emerald-400" />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              {supabaseConfigured
                ? "Supabase Cloud Sync ready. Unauthenticated sessions stay safely in Local Draft Mode."
                : "Curated Indian startup catalog active. Candidate drafts persist locally."}
            </p>
            <Link
              href="/"
              className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#f59e56] hover:underline"
            >
              <span>Product overview</span>
              <ArrowUpRight className="size-3" />
            </Link>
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
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="glass-elevated relative z-10 flex w-72 max-w-[84vw] flex-col rounded-none border-y-0 border-l-0 border-r border-white/12">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <Link
                href="/"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center gap-2.5"
              >
                <span className="btn-primary-accent flex size-8 items-center justify-center rounded-xl text-xs font-semibold">
                  RF
                </span>
                <span className="font-editorial text-lg font-medium text-foreground">
                  ReachForge
                </span>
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
        <header className="glass-nav sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0 lg:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="size-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="font-editorial truncate text-lg font-medium leading-tight text-foreground sm:text-xl">
                {pageContext.title}
              </h1>
              <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
                {pageContext.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <SupabaseAuthControl supabaseConfigured={supabaseConfigured} />
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
