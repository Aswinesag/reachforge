"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  HelpCircle,
  Loader2,
  Search,
  Sparkles,
  UserCircle,
  XCircle,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  calculateProfileCompletion,
  getCandidateProfileRepository,
} from "@/services/candidate/candidate.service";
import {
  getResearchStatusLabel,
  getSourceKindLabel,
  getStageLabel,
} from "@/services/discovery/startup-discovery.service";
import {
  buildMatchRecommendationsForCandidate,
  type DimensionAvailabilityState,
  type MatchConfidenceStatus,
  type RankedFounderMatchView,
} from "@/services/matching/matching.service";
import type {
  CandidateOnboardingProfile,
  Founder,
  SourceEvidence,
  Startup,
} from "@/types";

interface MatchesWorkspaceProps {
  startups: Startup[];
  founders: Founder[];
  evidence: SourceEvidence[];
}

function getConfidenceBadge(status: MatchConfidenceStatus): {
  label: string;
  variant: "verified" | "inferred" | "neutral";
} {
  switch (status) {
    case "high":
      return { label: "High evidence coverage", variant: "verified" };
    case "moderate":
      return { label: "Moderate evidence coverage", variant: "neutral" };
    case "provisional":
      return { label: "Provisional (low coverage)", variant: "inferred" };
    case "insufficient_data":
      return { label: "Insufficient data", variant: "neutral" };
  }
}

function getAvailabilityBadge(state: DimensionAvailabilityState): {
  label: string;
  variant: "verified" | "inferred" | "neutral" | "outline";
} {
  switch (state) {
    case "evaluated_match":
      return { label: "Strong alignment", variant: "verified" };
    case "evaluated_partial":
      return { label: "Partial alignment", variant: "inferred" };
    case "evaluated_mismatch":
      return { label: "Mismatch", variant: "outline" };
    case "candidate_missing":
      return { label: "Candidate info missing", variant: "neutral" };
    case "candidate_preference_unspecified":
      return { label: "Preference not specified", variant: "neutral" };
    case "startup_missing":
      return { label: "Startup info missing", variant: "neutral" };
    case "founder_missing":
      return { label: "Founder info missing", variant: "neutral" };
  }
}

export function MatchesWorkspace({
  startups,
  founders,
  evidence,
}: MatchesWorkspaceProps) {
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [profile, setProfile] =
    React.useState<CandidateOnboardingProfile | null>(null);
  const [selectedFounderId, setSelectedFounderId] = React.useState<
    string | null
  >(null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [confidenceFilter, setConfidenceFilter] = React.useState<
    "all" | "reliable_only"
  >("all");

  React.useEffect(() => {
    let active = true;
    const repo = getCandidateProfileRepository();

    repo
      .loadProfile()
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Unable to load your candidate profile."
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const profileReport = React.useMemo(
    () => calculateProfileCompletion(profile),
    [profile]
  );

  const hasMatchableCandidateSignals = React.useMemo(() => {
    if (!profile) return false;
    return (
      profile.skills.length > 0 ||
      profile.projects.length > 0 ||
      profile.workExperience.length > 0 ||
      profile.internships.length > 0 ||
      profile.preferredRoles.length > 0 ||
      profile.preferredIndustries.length > 0 ||
      profile.preferredStages.length > 0 ||
      profile.preferredLocations.length > 0
    );
  }, [profile]);

  const allMatches = React.useMemo<RankedFounderMatchView[]>(() => {
    if (!profile || !hasMatchableCandidateSignals) return [];
    return buildMatchRecommendationsForCandidate({
      candidate: profile,
      startups,
      founders,
      evidence,
    });
  }, [profile, hasMatchableCandidateSignals, startups, founders, evidence]);

  const filteredMatches = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMatches.filter(({ match, founder, startup }) => {
      if (
        confidenceFilter === "reliable_only" &&
        (match.confidenceStatus === "provisional" ||
          match.confidenceStatus === "insufficient_data")
      ) {
        return false;
      }
      if (!q) return true;
      return [
        founder.fullName,
        founder.roleTitle,
        startup.name,
        startup.industry,
        startup.hqCity ?? "",
        ...match.matchedSignals,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [allMatches, searchQuery, confidenceFilter]);

  const selectedView = React.useMemo(() => {
    if (filteredMatches.length === 0) return null;
    return (
      filteredMatches.find((m) => m.founder.id === selectedFounderId) ??
      filteredMatches[0] ??
      null
    );
  }, [filteredMatches, selectedFounderId]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Computing deterministic founder compatibility matches...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <Card>
        <CardContent className="flex items-start gap-3 p-6 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-medium">Unable to compute matches</p>
            <p className="text-xs">{loadError}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!profile || !hasMatchableCandidateSignals) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
            <Sparkles className="size-5" />
          </div>

          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Complete your profile to unlock founder matches
          </h2>

          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            ReachForge computes founder recommendations deterministically from
            your skills, projects, experience, and startup preferences. Add at
            least your skills, projects, or preferences in My Profile to rank{" "}
            {founders.length} researched founders across {startups.length}{" "}
            Indian startups.
          </p>

          <div className="mt-4">
            <Badge variant="inferred">
              Current profile completion: {profileReport.percentage}%
            </Badge>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/profile"
              className={buttonVariants({ variant: "default", size: "default" })}
            >
              <UserCircle className="size-4" />
              <span>Go to My Profile</span>
            </Link>
            <Link
              href="/discover"
              className={buttonVariants({ variant: "outline", size: "default" })}
            >
              <Building2 className="size-4" />
              <span>Browse Startups</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-editorial text-2xl font-medium tracking-tight text-foreground">
              Your Founder Matches
            </h2>
            <Badge variant="verified">
              {filteredMatches.length} Ranked Recommendations
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Deterministic compatibility ranking over applicable, evidence-backed
            dimensions for {profile.fullName || "your local draft profile"}.
          </p>
        </div>

        <Link href="/profile">
          <Badge variant={profileReport.isReadyForDiscovery ? "verified" : "inferred"}>
            Profile completeness: {profileReport.percentage}%
          </Badge>
        </Link>
      </section>

      {/* Filter Bar */}
      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="match-search">
              Search founder, startup, or matched skill
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                id="match-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. TypeScript, Sarvam, CTO..."
                className="pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="match-confidence-filter">Evidence filter</Label>
            <select
              id="match-confidence-filter"
              value={confidenceFilter}
              onChange={(e) =>
                setConfidenceFilter(
                  e.target.value as "all" | "reliable_only"
                )
              }
              className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-3 py-1.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
            >
              <option value="all">All matches (including provisional)</option>
              <option value="reliable_only">
                Exclude provisional (50%+ evidence coverage)
              </option>
            </select>
          </div>
        </CardContent>
      </Card>

      {filteredMatches.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            No founder matches meet the current search or evidence filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Ranked Match List */}
          <div className="space-y-3 lg:col-span-5">
            {filteredMatches.map(({ match, founder, startup }, index) => {
              const isSelected = selectedView?.founder.id === founder.id;
              const confidenceBadge = getConfidenceBadge(match.confidenceStatus);
              const topReasons = match.reasons
                .filter(
                  (r) => r.impact === "positive" || r.impact === "partial"
                )
                .slice(0, 2);

              return (
                <Card
                  key={founder.id}
                  className={`cursor-pointer transition-all ${
                    isSelected
                      ? "glass-elevated border-primary/60 ring-1 ring-primary/30"
                      : "hover:border-white/22 hover:bg-surface-elevated/45"
                  }`}
                  onClick={() => setSelectedFounderId(founder.id)}
                >
                  <CardHeader className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-muted-foreground">
                            #{index + 1}
                          </span>
                          <CardTitle className="text-sm">
                            {founder.fullName}
                          </CardTitle>
                        </div>
                        <CardDescription className="text-xs">
                          {founder.roleTitle} ·{" "}
                          <span className="font-medium text-foreground">
                            {startup.name}
                          </span>
                        </CardDescription>
                      </div>

                      <div className="text-right">
                        <p
                          className={`tabular-metrics font-mono text-base font-semibold ${
                            isSelected ? "text-[#f59e56]" : "text-foreground"
                          }`}
                        >
                          {match.overallScore}%
                        </p>
                        <p className="tabular-metrics text-[11px] text-muted-foreground">
                          {match.evidenceCoveragePercentage}% coverage
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={confidenceBadge.variant}>
                        {confidenceBadge.label}
                      </Badge>
                      <Badge variant="outline">
                        <FileCheck2 className="size-3" />
                        <span>
                          {getResearchStatusLabel(founder.researchStatus)}
                        </span>
                      </Badge>
                    </div>

                    {topReasons.length > 0 ? (
                      <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
                        {topReasons.map((reason, idx) => (
                          <li key={idx}>• {reason.summary}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Select to inspect dimension breakdown and missing data.
                      </p>
                    )}

                    <div className="flex items-center justify-between border-t border-border pt-2.5">
                      <span className="text-[11px] text-muted-foreground">
                        {startup.industry}
                        {startup.hqCity ? ` · ${startup.hqCity}` : ""}
                      </span>
                      <Link
                        href={`/founders/${founder.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className={buttonVariants({
                          variant: "outline",
                          size: "xs",
                          className: "gap-1",
                        })}
                      >
                        <span>View Founder</span>
                        <ArrowRight className="size-3" />
                      </Link>
                    </div>
                  </CardHeader>
                </Card>
              );
            })}
          </div>

          {/* Match Detail Breakdown */}
          {selectedView && (
            <div className="lg:col-span-7">
              <Card className="glass-elevated lg:sticky lg:top-20">
                <CardHeader className="space-y-4 border-b border-white/10">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="font-editorial text-xl font-medium">
                          {selectedView.founder.fullName}
                        </CardTitle>
                        <Badge
                          variant={
                            getConfidenceBadge(
                              selectedView.match.confidenceStatus
                            ).variant
                          }
                        >
                          {
                            getConfidenceBadge(
                              selectedView.match.confidenceStatus
                            ).label
                          }
                        </Badge>
                      </div>
                      <CardDescription>
                        {selectedView.founder.roleTitle} at{" "}
                        <Link
                          href={`/discover/${selectedView.startup.slug}`}
                          className="font-medium text-foreground underline underline-offset-4"
                        >
                          {selectedView.startup.name}
                        </Link>{" "}
                        · {selectedView.startup.industry}
                        {selectedView.startup.stage !== "unknown"
                          ? ` · ${getStageLabel(selectedView.startup.stage)}`
                          : ""}
                      </CardDescription>
                    </div>

                    <div className="flex gap-2">
                      <Link
                        href={`/founders/${selectedView.founder.id}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "xs",
                        })}
                      >
                        Founder Profile
                      </Link>
                      <Link
                        href={`/discover/${selectedView.startup.slug}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "xs",
                        })}
                      >
                        Startup Profile
                      </Link>
                    </div>
                  </div>

                  {selectedView.match.confidenceStatus === "provisional" && (
                    <div className="rounded-md border border-status-inferred-border bg-status-inferred-bg px-3 py-2 text-xs text-status-inferred-fg">
                      <strong>Provisional match:</strong> Only{" "}
                      {selectedView.match.evidenceCoveragePercentage}% of
                      scoring weight (
                      {selectedView.match.applicableWeight}/
                      {selectedView.match.totalWeight} pts) had sufficient
                      candidate and source data. Complete missing profile
                      sections or inspect missing source fields below.
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5 rounded-md border border-border bg-surface-subtle/60 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          Overall Compatibility
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                          {selectedView.match.overallScore}%
                        </span>
                      </div>
                      <Progress
                        value={selectedView.match.overallScore}
                        label="Overall compatibility"
                      />
                    </div>

                    <div className="space-y-1.5 rounded-md border border-border bg-surface-subtle/60 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          Evidence Coverage
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                          {selectedView.match.evidenceCoveragePercentage}% (
                          {selectedView.match.applicableWeight}/
                          {selectedView.match.totalWeight} pts)
                        </span>
                      </div>
                      <Progress
                        value={selectedView.match.evidenceCoveragePercentage}
                        label="Evidence coverage"
                      />
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-6 pt-5">
                  {/* Component Scoring Breakdown */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      Component Scoring Breakdown
                    </h3>

                    <div className="space-y-2.5">
                      {selectedView.match.dimensions.map((dim) => {
                        const badge = getAvailabilityBadge(
                          dim.availabilityState
                        );
                        return (
                          <div
                            key={dim.dimension}
                            className="space-y-1.5 rounded-md border border-border bg-surface-subtle/40 p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                {dim.availabilityState === "evaluated_match" ? (
                                  <CheckCircle2 className="size-3.5 text-status-verified-fg" />
                                ) : dim.availabilityState ===
                                  "evaluated_mismatch" ? (
                                  <XCircle className="size-3.5 text-destructive" />
                                ) : (
                                  <HelpCircle className="size-3.5 text-muted-foreground" />
                                )}
                                <span className="font-medium text-foreground">
                                  {dim.label}
                                </span>
                                <Badge variant={badge.variant}>
                                  {badge.label}
                                </Badge>
                              </div>

                              <span className="font-mono text-foreground">
                                {dim.isApplicable
                                  ? `${dim.earnedPoints}/${dim.weight} pts (${dim.normalizedScore}%)`
                                  : `Excluded (0/${dim.weight} weight)`}
                              </span>
                            </div>

                            {dim.reasons.map((reason, idx) => (
                              <p
                                key={idx}
                                className="leading-relaxed text-muted-foreground"
                              >
                                {reason}
                              </p>
                            ))}

                            {dim.matchedSignals.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {dim.matchedSignals.map((signal) => (
                                  <Badge key={signal} variant="verified">
                                    {signal}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Missing Information */}
                  {selectedView.match.missingSignals.length > 0 && (
                    <div className="space-y-2 border-t border-border pt-4 text-xs">
                      <h3 className="font-semibold uppercase tracking-wider text-foreground">
                        Missing Information (Excluded From Penalty)
                      </h3>
                      <ul className="space-y-1 text-muted-foreground">
                        {selectedView.match.missingSignals.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Source Evidence */}
                  <div className="space-y-2 border-t border-border pt-4 text-xs">
                    <h3 className="font-semibold uppercase tracking-wider text-foreground">
                      Source Evidence References (
                      {selectedView.match.sourceEvidenceRefs.length})
                    </h3>
                    <div className="space-y-1.5">
                      {selectedView.match.sourceEvidenceRefs.map((ref) => (
                        <div
                          key={ref.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-subtle/40 px-3 py-2"
                        >
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">
                              {getSourceKindLabel(ref.sourceKind)}
                            </Badge>
                            <span className="font-medium text-foreground">
                              {ref.sourceTitle ?? ref.entityType}
                            </span>
                          </div>
                          {ref.sourceUrl && (
                            <a
                              href={ref.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-foreground underline underline-offset-4"
                            >
                              <span>Source</span>
                              <ExternalLink className="size-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
