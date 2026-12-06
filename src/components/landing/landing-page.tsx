import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileText,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  UserCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getStageLabel } from "@/services/discovery/startup-discovery.service";
import type { Founder, SourceEvidence, Startup } from "@/types";

interface LandingPageProps {
  stats: {
    startupsCount: number;
    foundersCount: number;
    emailsCount: number;
    evidenceCount: number;
  };
  featuredStartups: Array<{
    startup: Startup;
    founder: Founder | null;
    evidence: SourceEvidence[];
  }>;
}

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Build your candidate profile",
    description:
      "Upload a text-based PDF resume for instant browser-side extraction or complete your education, skills, projects, and target startup preferences.",
    href: "/profile",
    icon: UserCircle,
  },
  {
    step: "02",
    title: "Discover relevant founders",
    description:
      "Browse a curated catalog of Indian startups and founders with documented domains, tech stacks, stages, and verification status.",
    href: "/discover",
    icon: Compass,
  },
  {
    step: "03",
    title: "Understand the matching evidence",
    description:
      "Inspect transparent compatibility scores broken down by skills, projects, industry, stage, location, and evidence coverage.",
    href: "/matches",
    icon: Sparkles,
  },
  {
    step: "04",
    title: "Generate and review personalized outreach",
    description:
      "Draft emails grounded strictly in verified candidate and founder records using local Ollama inference or manual editing before saving.",
    href: "/emails",
    icon: Mail,
  },
  {
    step: "05",
    title: "Track outreach activity",
    description:
      "Maintain an honest audit ledger of saved drafts and controlled self-test dispatches with clear Supabase or Local Draft Mode status.",
    href: "/outreach",
    icon: Send,
  },
] as const;

export function LandingPage({ stats, featuredStartups }: LandingPageProps) {
  const leadPreview = featuredStartups[0] ?? null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navigation */}
      <header className="glass-nav sticky top-0 z-40 border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="btn-primary-accent flex size-8 items-center justify-center rounded-xl text-xs font-semibold">
              RF
            </span>
            <span className="font-editorial text-xl font-medium tracking-tight text-foreground">
              ReachForge
            </span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-6 text-xs font-medium text-muted-foreground md:flex"
          >
            <Link href="/dashboard" className="hover:text-foreground">
              Overview
            </Link>
            <Link href="/discover" className="hover:text-foreground">
              Startups
            </Link>
            <Link href="/matches" className="hover:text-foreground">
              Matches
            </Link>
            <Link href="/emails" className="hover:text-foreground">
              Email Studio
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Sign In
            </Link>
            <Link
              href="/profile"
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              <span>Start Onboarding</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-18 sm:pb-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-6">
              <Badge variant="accent" className="px-3 py-1">
                <ShieldCheck className="size-3.5" />
                <span>Curated Indian Startup Outreach Workspace</span>
              </Badge>

              <h1 className="font-editorial text-4xl font-medium leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-[3.35rem]">
                Precision Founder Outreach, Built on Verified Evidence.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                ReachForge helps candidates build a structured profile from their
                CV, rank compatibility with Indian startup founders using
                transparent scoring, and craft human-reviewed cold emails
                grounded in cited public research.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/profile"
                  className={buttonVariants({ variant: "default", size: "lg" })}
                >
                  <span>Build Your Profile</span>
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  <span>Explore Workspace</span>
                </Link>
              </div>

              {/* Real Catalog Coverage Strip */}
              <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4">
                <div className="glass-subtle p-3">
                  <p className="tabular-metrics font-mono text-lg font-semibold text-foreground">
                    {stats.startupsCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Curated startups
                  </p>
                </div>
                <div className="glass-subtle p-3">
                  <p className="tabular-metrics font-mono text-lg font-semibold text-foreground">
                    {stats.foundersCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Founder profiles
                  </p>
                </div>
                <div className="glass-subtle p-3">
                  <p className="tabular-metrics font-mono text-lg font-semibold text-foreground">
                    {stats.emailsCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Researched emails
                  </p>
                </div>
                <div className="glass-subtle p-3">
                  <p className="tabular-metrics font-mono text-lg font-semibold text-foreground">
                    {stats.evidenceCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Source citations
                  </p>
                </div>
              </div>
            </div>

            {/* Layered Glass Product Preview */}
            <div className="lg:col-span-6">
              <div className="glass-elevated space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-primary" />
                    <span className="text-xs font-semibold text-foreground">
                      ReachForge Product Preview
                    </span>
                  </div>
                  <Badge variant="neutral">
                    Catalog data + illustrative draft
                  </Badge>
                </div>

                {/* Preview 1: Candidate & Resume Context */}
                <div className="glass-subtle space-y-2 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <FileText className="size-3.5 text-[#f59e56]" />
                      <span>1. Resume &amp; Candidate Context (Illustrative)</span>
                    </span>
                    <Badge variant="verified">PDF.js Parsed</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Skills, degree, internships, and projects extracted locally
                    in-browser and mapped to matching dimensions without
                    fabricating credentials.
                  </p>
                </div>

                {/* Preview 2: Real Catalog Startup + Founder Match */}
                {leadPreview && (
                  <div className="glass-surface space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#f59e56]">
                          2. Catalog Founder &amp; Evidence
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                          {leadPreview.founder?.fullName ?? leadPreview.startup.name}
                          {leadPreview.founder && (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {leadPreview.founder.roleTitle} at{" "}
                              {leadPreview.startup.name}
                            </span>
                          )}
                        </p>
                      </div>
                      <Badge variant="outline">
                        {getStageLabel(leadPreview.startup.stage)}
                      </Badge>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {leadPreview.startup.shortDescription}
                    </p>
                    {leadPreview.evidence[0] && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111827]/70 px-3 py-2 text-[11px]">
                        <span className="truncate text-muted-foreground">
                          Citation:{" "}
                          <span className="text-foreground">
                            {leadPreview.evidence[0].sourceTitle ??
                              leadPreview.evidence[0].sourceUrl}
                          </span>
                        </span>
                        <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                )}

                {/* Preview 3: Email Studio Draft */}
                <div className="glass-subtle space-y-2 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Mail className="size-3.5 text-[#f59e56]" />
                      <span>3. Grounded Email Studio (Illustrative)</span>
                    </span>
                    <Badge variant="inferred">Human Review Required</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Side-by-side verified founder research and editable draft
                    composer with explicit test-recipient safety controls.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5-Step Product Workflow */}
        <section className="border-t border-white/10 bg-[#0d1320]/60 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#f59e56]">
                Workflow
              </p>
              <h2 className="font-editorial text-3xl font-medium tracking-tight text-foreground">
                Five transparent steps from resume to verified outreach
              </h2>
              <p className="text-sm text-muted-foreground">
                Every score, email signal, and persistence status stays
                inspectable—no black-box rankings or automated mass blasts.
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.step}
                    href={item.href}
                    className="glass-surface group flex flex-col justify-between gap-4 p-5 transition-all hover:border-white/20 hover:bg-surface-elevated/70"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-[#f59e56]">
                          STEP {item.step}
                        </span>
                        <span className="flex size-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-muted-foreground group-hover:text-foreground">
                          <Icon className="size-4" />
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#f59e56]">
                      <span>Open module</span>
                      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                );
              })}

              {/* Real Catalog Snapshot Card */}
              <div className="glass-elevated flex flex-col justify-between gap-4 p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="size-4" />
                    <span>Zero-Fabrication Architecture</span>
                  </div>
                  <h3 className="font-editorial text-xl font-medium text-foreground">
                    Built for accuracy, not spam.
                  </h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Works offline in Local Draft Mode or synced privately per
                    authenticated user with PostgreSQL Row-Level Security.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/profile"
                    className={buttonVariants({ variant: "default", size: "sm" })}
                  >
                    Start Onboarding
                  </Link>
                  <Link
                    href="/discover"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Browse Catalog
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
