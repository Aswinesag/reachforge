"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Circle,
  Compass,
  FileSearch,
  Mail,
  Send,
  Sparkles,
  UserCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  calculateProfileCompletion,
  getCandidateProfileRepository,
  type PersistenceMode,
} from "@/services/candidate/candidate.service";
import type { CatalogSummaryStats } from "@/services/discovery/startup-discovery.service";
import {
  getOutreachDraftRepository,
  getOutreachEventRepository,
} from "@/services/outreach/outreach.service";
import type { CandidateOnboardingProfile } from "@/types";

interface DashboardOverviewProps {
  supabaseConfigured: boolean;
  catalogSummary: CatalogSummaryStats;
}

export function DashboardOverview({
  supabaseConfigured,
  catalogSummary,
}: DashboardOverviewProps) {
  const [loading, setLoading] = React.useState(true);
  const [profile, setProfile] =
    React.useState<CandidateOnboardingProfile | null>(null);
  const [persistenceMode, setPersistenceMode] = React.useState<PersistenceMode>(
    supabaseConfigured ? "supabase" : "local_draft"
  );
  const [updatedAt, setUpdatedAt] = React.useState<string | null>(null);
  const [outreachCounts, setOutreachCounts] = React.useState<{
    drafts: number;
    events: number;
  }>({ drafts: 0, events: 0 });

  React.useEffect(() => {
    let active = true;
    const repo = getCandidateProfileRepository();

    const load = () => {
      Promise.all([
        repo.loadProfile(),
        getOutreachDraftRepository().listDrafts(),
        getOutreachEventRepository().listAllEvents(),
      ]).then(([result, draftsRes, eventsRes]) => {
        if (!active) return;
        setProfile(result.profile);
        setPersistenceMode(result.mode);
        setUpdatedAt(result.updatedAt);
        setOutreachCounts({
          drafts: draftsRes.drafts.length,
          events: eventsRes.events.length,
        });
        setLoading(false);
      });
    };

    load();
    const handleAuthChanged = () => load();
    window.addEventListener("reachforge:auth-changed", handleAuthChanged);

    return () => {
      active = false;
      window.removeEventListener("reachforge:auth-changed", handleAuthChanged);
    };
  }, []);

  const completion = React.useMemo(
    () => calculateProfileCompletion(profile),
    [profile]
  );

  const personalSection = completion.sections.find((s) => s.id === "personal");
  const educationSection = completion.sections.find(
    (s) => s.id === "education"
  );
  const backgroundSection = completion.sections.find(
    (s) => s.id === "background"
  );
  const preferencesSection = completion.sections.find(
    (s) => s.id === "preferences"
  );
  const cvSection = completion.sections.find((s) => s.id === "cv");

  const checklistItems = [
    {
      id: "personal",
      title: "Complete personal info & profile links",
      detail:
        personalSection?.status === "complete"
          ? "Personal details and links added."
          : personalSection?.missingItems.join(", ") ?? "Add name, email, and links.",
      done: personalSection?.status === "complete",
      href: "/profile#personal",
    },
    {
      id: "education",
      title: "Add education background",
      detail:
        educationSection?.status === "complete"
          ? "Institution, degree, field, and graduation year recorded."
          : educationSection?.missingItems.join(", ") ?? "Add education details.",
      done: educationSection?.status === "complete",
      href: "/profile#education",
    },
    {
      id: "cv-background",
      title: "Upload PDF CV or add skills & projects",
      detail:
        cvSection?.status === "complete" ||
        backgroundSection?.status === "complete"
          ? `Skills listed: ${profile?.skills.length ?? 0} · CV ${profile?.cv.filename ? "attached" : "optional"}`
          : "Upload your CV for PDF.js extraction or fill skills, experience, and projects manually.",
      done:
        cvSection?.status === "complete" &&
        backgroundSection?.status !== "incomplete",
      href: "/profile#cv",
    },
    {
      id: "preferences",
      title: "Define startup & role preferences",
      detail:
        preferencesSection?.status === "complete"
          ? "Roles, industries, stages, and locations configured."
          : preferencesSection?.missingItems.join(", ") ??
            "Select target roles, industries, stages, and cities.",
      done: preferencesSection?.status === "complete",
      href: "/profile#preferences",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Welcome Header */}
      <section className="glass-elevated flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-7">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Indian Startup Career Networking</Badge>
            <Badge variant={persistenceMode === "supabase" ? "verified" : "inferred"}>
              {persistenceMode === "supabase"
                ? "Cloud Sync Active"
                : "Local Draft Mode"}
            </Badge>
          </div>
          <h2 className="font-editorial text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            {profile?.fullName
              ? `Welcome back, ${profile.fullName}`
              : "Welcome to ReachForge"}
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Build a grounded candidate profile, inspect researched Indian
            startups and deterministic founder matches, and compose
            evidence-backed cold emails in Email Studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/profile"
            className={buttonVariants({ variant: "default", size: "default" })}
          >
            <UserCircle className="size-4" />
            <span>{profile ? "Edit My Profile" : "Complete My Profile"}</span>
          </Link>
          <Link
            href="/discover"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <Compass className="size-4" />
            <span>Discover Startups</span>
          </Link>
          <Link
            href="/matches"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <Sparkles className="size-4" />
            <span>My Matches</span>
          </Link>
        </div>
      </section>

      {/* Live Workspace Metrics */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-surface p-4">
          <p className="text-xs text-muted-foreground">Curated Startups</p>
          <p className="tabular-metrics mt-1 font-mono text-2xl font-semibold text-foreground">
            {catalogSummary.startupCount}
          </p>
        </div>
        <div className="glass-surface p-4">
          <p className="text-xs text-muted-foreground">Researched Founders</p>
          <p className="tabular-metrics mt-1 font-mono text-2xl font-semibold text-foreground">
            {catalogSummary.founderCount}
          </p>
        </div>
        <div className="glass-surface p-4">
          <p className="text-xs text-muted-foreground">Saved Drafts</p>
          <p className="tabular-metrics mt-1 font-mono text-2xl font-semibold text-foreground">
            {loading ? "—" : outreachCounts.drafts}
          </p>
        </div>
        <div className="glass-surface p-4">
          <p className="text-xs text-muted-foreground">Activity Events</p>
          <p className="tabular-metrics mt-1 font-mono text-2xl font-semibold text-foreground">
            {loading ? "—" : outreachCounts.events}
          </p>
        </div>
      </section>

      {/* Profile Completion + Onboarding Checklist */}
      <section className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Profile Completion</CardTitle>
              <span className="font-mono text-sm font-semibold text-foreground">
                {loading ? "—" : `${completion.percentage}%`}
              </span>
            </div>
            <CardDescription>
              Calculated transparently from completed profile sections (no
              inflated scores).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress
              value={loading ? 0 : completion.percentage}
              label="Candidate profile completion"
            />

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {loading
                  ? "Checking saved profile..."
                  : `${completion.completedSectionsCount} of ${completion.totalSectionsCount} sections complete`}
              </span>
              <span className="font-mono">
                {loading
                  ? "0 / 100 pts"
                  : `${completion.earnedPoints} / ${completion.totalPoints} pts`}
              </span>
            </div>

            {!loading && (
              <div className="space-y-2 border-t border-border pt-3">
                {completion.sections.map((section) => (
                  <div
                    key={section.id}
                    className="flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-medium text-foreground">
                        {section.label}
                      </p>
                      {section.missingItems.length > 0 ? (
                        <p className="text-[11px] text-muted-foreground">
                          Missing: {section.missingItems.join(", ")}
                        </p>
                      ) : (
                        <p className="text-[11px] text-status-verified-fg">
                          All required fields recorded
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={
                        section.status === "complete"
                          ? "verified"
                          : section.status === "partial"
                            ? "inferred"
                            : "neutral"
                      }
                    >
                      {section.earnedPoints}/{section.maxPoints}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            {updatedAt && (
              <p className="border-t border-border pt-2.5 text-[11px] text-muted-foreground">
                Last saved:{" "}
                <span className="font-mono">
                  {new Date(updatedAt).toLocaleString()}
                </span>
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Onboarding Checklist</CardTitle>
              <Badge variant={completion.isReadyForDiscovery ? "verified" : "neutral"}>
                {completion.isReadyForDiscovery
                  ? "Ready for matching"
                  : "Onboarding in progress"}
              </Badge>
            </div>
            <CardDescription>
              Complete these steps so future matching and personalised outreach
              have grounded candidate context.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {checklistItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="glass-subtle flex items-start justify-between gap-3 p-3.5 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
              >
                <div className="flex items-start gap-3">
                  {item.done ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-status-verified-fg" />
                  ) : (
                    <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}

            <div className="rounded-md border border-border bg-card p-3.5 text-xs leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">Getting Started</p>
              <p className="mt-1">
                Start in{" "}
                <Link
                  href="/profile"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  My Profile
                </Link>{" "}
                by uploading a PDF CV for local PDF.js extraction or filling in
                your education, skills, projects, and startup preferences
                directly.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Honest Empty States for Upcoming Modules */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            Workspace Activity & Module Status
          </h3>
          <span className="text-xs text-muted-foreground">
            Live counts only — no sample data
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-8 items-center justify-center rounded-md border border-border bg-surface-subtle text-foreground">
                  <Building2 className="size-4" />
                </span>
                <Badge variant="verified">
                  {catalogSummary.startupCount} startups
                </Badge>
              </div>
              <CardTitle className="pt-2">Startup Discovery</CardTitle>
              <CardDescription>
                {catalogSummary.startupCount} researched Indian startups indexed
                ({catalogSummary.corroboratedStartupCount} corroborated across
                multiple sources). View ranked matches under{" "}
                <Link
                  href="/matches"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Your Matches
                </Link>
                .
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                href="/discover"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "w-full",
                })}
              >
                Explore Startups
              </Link>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-8 items-center justify-center rounded-md border border-border bg-surface-subtle text-foreground">
                  <FileSearch className="size-4" />
                </span>
                <Badge variant="verified">
                  {catalogSummary.founderCount} founders ·{" "}
                  {catalogSummary.evidenceCount} sources
                </Badge>
              </div>
              <CardTitle className="pt-2">Founder Research</CardTitle>
              <CardDescription>
                {catalogSummary.founderCount} founder profiles backed by{" "}
                {catalogSummary.evidenceCount} SourceEvidence records. Inspect
                researched emails and DNS MX checks inside{" "}
                <Link
                  href="/emails?tab=research"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Email Studio
                </Link>
                .
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                href="/research"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "w-full",
                })}
              >
                Browse Founders
              </Link>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-8 items-center justify-center rounded-md border border-border bg-surface-subtle text-foreground">
                  <Send className="size-4" />
                </span>
                <Badge variant={outreachCounts.drafts > 0 ? "verified" : "neutral"}>
                  {loading
                    ? "Loading..."
                    : `${outreachCounts.drafts} draft${outreachCounts.drafts === 1 ? "" : "s"} · ${outreachCounts.events} event${outreachCounts.events === 1 ? "" : "s"}`}
                </Badge>
              </div>
              <CardTitle className="pt-2">Outreach Activity</CardTitle>
              <CardDescription>
                {loading
                  ? "Reading saved drafts and outreach activity..."
                  : outreachCounts.drafts === 0 && outreachCounts.events === 0
                    ? "No cold-email drafts or test-send events recorded yet. Compose grounded drafts or run controlled self-test sends in Email Studio."
                    : `${outreachCounts.drafts} saved draft${outreachCounts.drafts === 1 ? "" : "s"} and ${outreachCounts.events} logged activity event${outreachCounts.events === 1 ? "" : "s"} stored in ${persistenceMode === "supabase" ? "Supabase" : "Local Draft Mode"}.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Link
                href="/emails"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "flex-1 gap-1.5",
                })}
              >
                <Mail className="size-3.5" />
                <span>Studio</span>
              </Link>
              <Link
                href="/outreach"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "flex-1 gap-1.5",
                })}
              >
                <Send className="size-3.5" />
                <span>Tracker</span>
              </Link>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
