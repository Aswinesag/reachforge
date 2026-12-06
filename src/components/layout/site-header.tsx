import Link from "next/link";
import { Compass, Database, FileText, Mail, ShieldCheck, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  status: "ready" | "planned";
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/", icon: Compass, status: "ready" },
  { label: "Profile & CV", href: "#modules", icon: FileText, status: "planned" },
  { label: "Startups", href: "#modules", icon: Database, status: "planned" },
  { label: "Matches", href: "#modules", icon: UserCheck, status: "planned" },
  { label: "Outreach", href: "#modules", icon: Mail, status: "planned" },
];

export function SiteHeader({ supabaseConfigured }: { supabaseConfigured: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-xs">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground"
          >
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
              RF
            </span>
            <span>ReachForge</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <Badge variant={supabaseConfigured ? "verified" : "neutral"}>
            <ShieldCheck className="size-3" />
            <span>
              {supabaseConfigured ? "Supabase connected" : "Local foundation mode"}
            </span>
          </Badge>
          <Badge variant="outline" className="hidden sm:inline-flex">
            Phase 1
          </Badge>
        </div>
      </div>
    </header>
  );
}
