"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCheck2,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Users,
} from "lucide-react";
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
  getResearchStatusLabel,
  getStageLabel,
  INDIAN_HUB_LOCATION_OPTIONS,
  INDUSTRY_OPTIONS,
  searchCuratedStartups,
  STARTUP_STAGE_OPTIONS,
  type StartupDiscoveryFilters,
  type StartupSearchResult,
} from "@/services/discovery/startup-discovery.service";

const INITIAL_FILTERS: StartupDiscoveryFilters = {
  query: "",
  industry: "all",
  stage: "all",
  location: "all",
  page: 1,
  pageSize: 9,
};

interface DiscoveryWorkspaceProps {
  initialResult: StartupSearchResult;
}

export function DiscoveryWorkspace({
  initialResult,
}: DiscoveryWorkspaceProps) {
  const [filters, setFilters] =
    React.useState<StartupDiscoveryFilters>(INITIAL_FILTERS);
  const [profileCompletionPct, setProfileCompletionPct] = React.useState<
    number | null
  >(null);

  React.useEffect(() => {
    let active = true;
    const repo = getCandidateProfileRepository();
    repo.loadProfile().then((result) => {
      if (!active) return;
      const report = calculateProfileCompletion(result.profile);
      setProfileCompletionPct(report.percentage);
    });
    return () => {
      active = false;
    };
  }, []);

  const searchResult = React.useMemo(() => {
    const isInitial =
      filters.query === "" &&
      filters.industry === "all" &&
      filters.stage === "all" &&
      filters.location === "all" &&
      filters.page === 1 &&
      filters.pageSize === 9;

    return isInitial ? initialResult : searchCuratedStartups(filters);
  }, [filters, initialResult]);

  const hasActiveFilters =
    filters.query.trim() !== "" ||
    filters.industry !== "all" ||
    filters.stage !== "all" ||
    filters.location !== "all";

  const updateFilter = (patch: Partial<StartupDiscoveryFilters>) => {
    setFilters((prev) => ({
      ...prev,
      ...patch,
      page: patch.page ?? 1,
    }));
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Discover Indian Startups
            </h2>
            <Badge variant="verified">
              {initialResult.totalCount} Curated Startups
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Browse source-attributed Indian startups and inspect their
            researched founders. View personalized compatibility rankings in{" "}
            <Link
              href="/matches"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Your Matches
            </Link>
            .
          </p>
        </div>

        {profileCompletionPct !== null && (
          <Link href="/profile">
            <Badge variant={profileCompletionPct >= 50 ? "verified" : "inferred"}>
              My Profile: {profileCompletionPct}% complete
            </Badge>
          </Link>
        )}
      </section>

      {/* Filter Bar */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              <span>Search &amp; Filters</span>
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
            Showing {searchResult.totalCount} matching startup
            {searchResult.totalCount === 1 ? "" : "s"} from the curated Indian
            startup repository.
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="discover-search">Search startup, stack, founder</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                id="discover-search"
                value={filters.query}
                onChange={(e) => updateFilter({ query: e.target.value })}
                placeholder="e.g. Appsmith, Python, AI..."
                className="pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="discover-industry">Industry</Label>
            <select
              id="discover-industry"
              value={filters.industry}
              onChange={(e) => updateFilter({ industry: e.target.value })}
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
                updateFilter({
                  stage: e.target.value as StartupDiscoveryFilters["stage"],
                })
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
              onChange={(e) => updateFilter({ location: e.target.value })}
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

      {/* Results Grid */}
      {searchResult.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
              <Building2 className="size-5" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              No startups match the selected filters
            </h3>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Try broadening your search query, industry, stage, or city filter
              to view other researched Indian startups.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-5"
              onClick={() => setFilters(INITIAL_FILTERS)}
            >
              <RotateCcw className="size-3.5" />
              <span>Reset all filters</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {searchResult.items.map((item) => {
              const { startup, founders, sourceCount, completenessPercentage } =
                item;
              const isCorroborated = startup.researchStatus === "corroborated";

              return (
                <Card
                  key={startup.id}
                  className="flex flex-col justify-between transition-colors hover:border-foreground/25"
                >
                  <CardHeader className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <CardTitle className="text-base">
                          <Link
                            href={`/discover/${startup.slug}`}
                            className="hover:underline underline-offset-4"
                          >
                            {startup.name}
                          </Link>
                        </CardTitle>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>{startup.industry}</span>
                          {startup.hqCity && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3" />
                                {startup.hqCity}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {startup.stage !== "unknown" && (
                        <Badge variant="outline">
                          {getStageLabel(startup.stage)}
                        </Badge>
                      )}
                    </div>

                    <CardDescription className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                      {startup.shortDescription ??
                        "No verified description recorded."}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={isCorroborated ? "verified" : "neutral"}>
                        <FileCheck2 className="size-3" />
                        <span>
                          {getResearchStatusLabel(startup.researchStatus)}
                        </span>
                      </Badge>
                      <Badge variant="outline">
                        {sourceCount} source{sourceCount === 1 ? "" : "s"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-surface-subtle/60 px-3 py-2 text-xs">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Users className="size-3.5 shrink-0" />
                        <span>
                          <strong className="font-medium text-foreground">
                            {founders.length}
                          </strong>{" "}
                          founder{founders.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div className="text-right text-muted-foreground">
                        Completeness:{" "}
                        <strong className="font-mono font-medium text-foreground">
                          {completenessPercentage}%
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                      {startup.websiteUrl ? (
                        <a
                          href={startup.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                          <span className="font-mono">
                            {startup.domain ?? "Website"}
                          </span>
                          <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          No site URL
                        </span>
                      )}

                      <Link
                        href={`/discover/${startup.slug}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "xs",
                          className: "gap-1",
                        })}
                      >
                        <span>View Profile</span>
                        <ArrowRight className="size-3" />
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {searchResult.totalPages > 1 && (
            <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                Page{" "}
                <strong className="font-medium text-foreground">
                  {searchResult.page}
                </strong>{" "}
                of{" "}
                <strong className="font-medium text-foreground">
                  {searchResult.totalPages}
                </strong>{" "}
                ({searchResult.totalCount} total)
              </span>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={searchResult.page <= 1}
                  onClick={() => updateFilter({ page: searchResult.page - 1 })}
                >
                  <ChevronLeft className="size-3.5" />
                  <span>Previous</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={searchResult.page >= searchResult.totalPages}
                  onClick={() => updateFilter({ page: searchResult.page + 1 })}
                >
                  <span>Next</span>
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
