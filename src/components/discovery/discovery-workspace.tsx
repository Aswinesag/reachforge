"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, RotateCcw, Search, SlidersHorizontal, UserCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  calculateProfileCompletion,
  getCandidateProfileRepository,
} from "@/services/candidate/candidate.service";
import {
  INDIAN_HUB_LOCATION_OPTIONS,
  INDUSTRY_OPTIONS,
  STARTUP_STAGE_OPTIONS,
  startupFilterSchema,
  type StartupDiscoveryFilters,
} from "@/services/discovery/startup-discovery.service";

const INITIAL_FILTERS: StartupDiscoveryFilters = {
  query: "",
  industry: "all",
  stage: "all",
  location: "all",
};

export function DiscoveryWorkspace() {
  const [filters, setFilters] =
    React.useState<StartupDiscoveryFilters>(INITIAL_FILTERS);
  const [profileCompletionPct, setProfileCompletionPct] = React.useState<
    number | null
  >(null);
  const [isReadyForDiscovery, setIsReadyForDiscovery] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    const repo = getCandidateProfileRepository();
    repo.loadProfile().then((result) => {
      if (!active) return;
      const report = calculateProfileCompletion(result.profile);
      setProfileCompletionPct(report.percentage);
      setIsReadyForDiscovery(report.isReadyForDiscovery);
    });
    return () => {
      active = false;
    };
  }, []);

  const hasActiveFilters =
    filters.query.trim() !== "" ||
    filters.industry !== "all" ||
    filters.stage !== "all" ||
    filters.location !== "all";

  const validatedFilters = startupFilterSchema.safeParse(filters);
  const activeStageLabel =
    STARTUP_STAGE_OPTIONS.find((s) => s.value === filters.stage)?.label ??
    filters.stage;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Discover Indian Startups
            </h2>
            <Badge variant="neutral">Phase 3 Database Pending</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Filter Indian startups by sector, funding stage, and hub location.
            Real records and founder compatibility scores will populate in Phase
            3.
          </p>
        </div>

        {profileCompletionPct !== null && (
          <Badge variant={isReadyForDiscovery ? "verified" : "inferred"}>
            Profile completion: {profileCompletionPct}%
          </Badge>
        )}
      </section>

      {/* Filter Bar */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              <span>Discovery Filters</span>
            </CardTitle>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setFilters(INITIAL_FILTERS)}
              >
                <RotateCcw className="size-3" />
                <span>Reset filters</span>
              </Button>
            )}
          </div>
          <CardDescription>
            Configure your search criteria. No sample startups are shown in Phase
            2.
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="discover-search">Search startups or stack</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                id="discover-search"
                value={filters.query}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, query: e.target.value }))
                }
                placeholder="Name, domain, or skill..."
                className="pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="discover-industry">Industry</Label>
            <select
              id="discover-industry"
              value={filters.industry}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, industry: e.target.value }))
              }
              className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="all">All industries</option>
              {INDUSTRY_OPTIONS.map((industry) => (
                <option key={industry} value={industry}>
                  {industry}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="discover-stage">Startup stage</Label>
            <select
              id="discover-stage"
              value={filters.stage}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  stage: e.target.value as StartupDiscoveryFilters["stage"],
                }))
              }
              className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="all">All stages</option>
              {STARTUP_STAGE_OPTIONS.map((stage) => (
                <option key={stage.value} value={stage.value}>
                  {stage.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="discover-location">Location</Label>
            <select
              id="discover-location"
              value={filters.location}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, location: e.target.value }))
              }
              className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="all">All locations</option>
              {INDIAN_HUB_LOCATION_OPTIONS.map((location) => (
                <option key={location} value={location}>
                  {location}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Empty State */}
      <Card>
        <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
            <Building2 className="size-5" />
          </div>

          <h3 className="mt-4 text-base font-semibold text-foreground">
            No startup recommendations available yet
          </h3>

          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            ReachForge never displays synthetic or placeholder startup records.
            Startup discovery and founder ranking require two prerequisites:
          </p>

          <ul className="mt-4 max-w-lg space-y-2 text-left text-xs text-muted-foreground">
            <li className="rounded-md border border-border bg-surface-subtle/50 px-3.5 py-2.5">
              <span className="font-medium text-foreground">
                1. Completed candidate profile:
              </span>{" "}
              {isReadyForDiscovery
                ? `Your profile (${profileCompletionPct ?? 0}%) meets the baseline fields for matching.`
                : `Your profile is currently ${profileCompletionPct ?? 0}% complete. Add your personal details, skills, and target preferences in My Profile.`}
            </li>
            <li className="rounded-md border border-border bg-surface-subtle/50 px-3.5 py-2.5">
              <span className="font-medium text-foreground">
                2. Researched Indian startup database:
              </span>{" "}
              Source-verified startup, founder, and matching modules will be
              connected in Phase 3.
            </li>
          </ul>

          {hasActiveFilters && validatedFilters.success && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <span>Active filters:</span>
              {filters.query.trim() && (
                <Badge variant="outline">Query: {filters.query.trim()}</Badge>
              )}
              {filters.industry !== "all" && (
                <Badge variant="outline">Industry: {filters.industry}</Badge>
              )}
              {filters.stage !== "all" && (
                <Badge variant="outline">Stage: {activeStageLabel}</Badge>
              )}
              {filters.location !== "all" && (
                <Badge variant="outline">Location: {filters.location}</Badge>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/profile"
              className={buttonVariants({ variant: "default", size: "default" })}
            >
              <UserCircle className="size-4" />
              <span>
                {isReadyForDiscovery
                  ? "Review My Profile"
                  : "Complete My Profile"}
              </span>
            </Link>
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: "outline", size: "default" })}
            >
              <span>Back to Dashboard</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
