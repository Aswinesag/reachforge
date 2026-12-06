import {
  Building2,
  CheckCircle2,
  Database,
  FileSearch,
  FileText,
  Layers,
  MailCheck,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/lib/supabase/config";

interface ModuleSpec {
  title: string;
  description: string;
  layer: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PLANNED_MODULES: ModuleSpec[] = [
  {
    title: "Candidate Profile & CV Parsing",
    description:
      "Extract candidate skills, projects, and preferences locally using PDF.js with strict Zod validation.",
    layer: "src/services/candidate",
    icon: FileText,
  },
  {
    title: "Indian Startup Discovery",
    description:
      "Structured directory of Indian startups with stage, city, hiring focus, and verified primary source URLs.",
    layer: "src/services/discovery",
    icon: Building2,
  },
  {
    title: "Founder Research & Provenance",
    description:
      "Founder profiles backed by timestamped SourceEvidence records across official sites and public profiles.",
    layer: "src/services/research",
    icon: FileSearch,
  },
  {
    title: "Matching & Ranking Engine",
    description:
      "Deterministic, explainable compatibility scoring across skills, domain, stage, and role relevance.",
    layer: "src/services/matching",
    icon: Sparkles,
  },
  {
    title: "Email Discovery & Verification",
    description:
      "Separates public addresses from pattern-inferred candidates; DNS/MX checks never claim mailbox proof.",
    layer: "src/services/email",
    icon: MailCheck,
  },
  {
    title: "Drafting & Outreach Tracking",
    description:
      "Personalised draft editor, clipboard workflow, and test-only sending restricted to the candidate email.",
    layer: "src/services/outreach",
    icon: Send,
  },
];

const CORE_ENTITIES = [
  "Candidate",
  "Startup",
  "Founder",
  "FounderEmail",
  "SourceEvidence",
  "FounderMatch",
  "OutreachDraft",
  "OutreachEvent",
] as const;

export default function HomePage() {
  const supabaseConfigured = isSupabaseConfigured();
  const supabaseAdminConfigured = isSupabaseAdminConfigured();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader supabaseConfigured={supabaseConfigured} />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Workspace Hero Summary */}
        <section className="flex flex-col gap-4 border-b border-border pb-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">Phase 1 · Architecture & Foundation</Badge>
            <Badge variant="outline">Modular Monolith · Next.js App Router</Badge>
          </div>

          <div className="max-w-3xl space-y-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Targeted career networking for Indian startup founder outreach
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              ReachForge helps students, aspiring engineers, and job seekers evaluate startup
              compatibility, inspect source-backed founder research, distinguish public from
              inferred email addresses, and craft personalised outreach drafts.
            </p>
          </div>
        </section>

        {/* System Readiness & Safety Guardrails */}
        <section className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Database className="size-4 text-muted-foreground" />
                  <span>Environment & Persistence Readiness</span>
                </CardTitle>
                <Badge variant={supabaseConfigured ? "verified" : "inferred"}>
                  {supabaseConfigured ? "Configured" : "Awaiting Phase 2 Credentials"}
                </Badge>
              </div>
              <CardDescription>
                Application boots cleanly without immediate Supabase credentials. Schema and typed
                clients are prepared for Phase 2 connection.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2">
                <span className="font-medium text-foreground">Supabase Public Client</span>
                <span className="font-mono text-muted-foreground">
                  {supabaseConfigured ? "ready" : "not_set"}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2">
                <span className="font-medium text-foreground">Supabase Server Admin</span>
                <span className="font-mono text-muted-foreground">
                  {supabaseAdminConfigured ? "ready" : "not_set"}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2">
                <span className="font-medium text-foreground">Health Endpoint</span>
                <span className="font-mono text-muted-foreground">GET /api/health</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="size-4 text-muted-foreground" />
                <span>Engineering & Verification Guardrails</span>
              </CardTitle>
              <CardDescription>
                Core product invariants enforced at the type, schema, and service layers.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-status-verified-fg" />
                  <span>
                    Zero fabricated startups, founders, or emails; every record links to{" "}
                    <code className="font-mono text-foreground">SourceEvidence</code>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-status-verified-fg" />
                  <span>
                    Publicly listed emails are strictly separated from pattern-inferred addresses,
                    and MX validation never claims mailbox existence.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-status-verified-fg" />
                  <span>
                    Test email sending is restricted to the candidate&apos;s own email address;
                    real founders are never emailed automatically.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-status-verified-fg" />
                  <span>
                    Modular matching and email generation require no external paid LLM APIs.
                  </span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </section>

        {/* Modular Architecture Map */}
        <section id="modules" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Planned Application Modules
              </h2>
              <p className="text-xs text-muted-foreground">
                Business logic is isolated in <code className="font-mono">src/services</code>{" "}
                outside UI routes and components.
              </p>
            </div>
            <Badge variant="neutral">6 Service Boundaries</Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PLANNED_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <Card key={mod.title} className="flex flex-col justify-between">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex size-8 items-center justify-center rounded-md border border-border bg-surface-subtle text-foreground">
                        <Icon className="size-4" />
                      </span>
                      <Badge variant="neutral">Phase 2+</Badge>
                    </div>
                    <CardTitle className="pt-2">{mod.title}</CardTitle>
                    <CardDescription>{mod.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="font-mono text-[11px] text-muted-foreground">{mod.layer}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Core Data Entities */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-muted-foreground" />
            <h2 className="text-base font-semibold text-foreground">
              Core Relational Entities
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {CORE_ENTITIES.map((entity) => (
              <Badge key={entity} variant="outline" className="font-mono text-xs">
                {entity}
              </Badge>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            PostgreSQL DDL defined in{" "}
            <code className="font-mono text-foreground">
              supabase/migrations/0001_initial_schema.sql
            </code>{" "}
            and mirrored in <code className="font-mono text-foreground">src/types/database.ts</code>
            .
          </p>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <span>ReachForge · Career Networking Workspace</span>
          <span>Foundation Phase · No fabricated records or automated sending</span>
        </div>
      </footer>
    </div>
  );
}
