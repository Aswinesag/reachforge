"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, FileCheck2, Search } from "lucide-react";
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
import { getResearchStatusLabel } from "@/services/discovery/startup-discovery.service";
import type { ResearchedFounderListItem } from "@/services/research/founder-research.service";
import type { ResearchStatus } from "@/types";

interface ResearchDirectoryProps {
  founders: ResearchedFounderListItem[];
}

export function ResearchDirectory({ founders }: ResearchDirectoryProps) {
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState<ResearchStatus | "all">("all");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return founders.filter(({ founder, startup }) => {
      if (status !== "all" && founder.researchStatus !== status) {
        return false;
      }
      if (!q) return true;
      return [
        founder.fullName,
        founder.roleTitle,
        founder.bioSummary ?? "",
        startup.name,
        startup.industry,
        ...founder.priorCompanies,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [founders, query, status]);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Founder Research Directory
            </h2>
            <Badge variant="verified">{founders.length} Researched Founders</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Inspect source-attributed founder profiles across the curated Indian
            startup dataset. Open{" "}
            <Link
              href="/matches"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Your Matches
            </Link>{" "}
            for ranking or{" "}
            <Link
              href="/emails"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Email Studio
            </Link>{" "}
            for contact verification and outreach drafting.
          </p>
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Filter Researched Founders</CardTitle>
          <CardDescription>
            Showing {filtered.length} of {founders.length} founders.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="research-search">
              Search founder, startup, or prior company
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                id="research-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Tanmai, Freshworks, Sarvam..."
                className="pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="research-status">Research status</Label>
            <select
              id="research-status"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as ResearchStatus | "all")
              }
              className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="all">All statuses</option>
              <option value="corroborated">Corroborated (2+ sources)</option>
              <option value="primary_sourced">Primary sourced</option>
              <option value="partial">Partial</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map(({ founder, startup, evidenceCount }) => (
          <Card key={founder.id} className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    <Link
                      href={`/founders/${founder.id}`}
                      className="hover:underline underline-offset-4"
                    >
                      {founder.fullName}
                    </Link>
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    {founder.roleTitle} ·{" "}
                    <Link
                      href={`/discover/${startup.slug}`}
                      className="font-medium text-foreground hover:underline underline-offset-4"
                    >
                      {startup.name}
                    </Link>
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    founder.researchStatus === "corroborated"
                      ? "verified"
                      : founder.researchStatus === "partial"
                        ? "inferred"
                        : "neutral"
                  }
                >
                  <FileCheck2 className="size-3" />
                  <span>
                    {founder.researchStatus === "corroborated"
                      ? "Corroborated"
                      : founder.researchStatus === "primary_sourced"
                        ? "Primary"
                        : "Partial"}
                  </span>
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-3 text-xs">
              {founder.bioSummary && (
                <p className="line-clamp-3 leading-relaxed text-muted-foreground">
                  {founder.bioSummary}
                </p>
              )}

              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-muted-foreground">
                  {evidenceCount} evidence record
                  {evidenceCount === 1 ? "" : "s"} ·{" "}
                  {getResearchStatusLabel(founder.researchStatus)}
                </span>
                <Link
                  href={`/founders/${founder.id}`}
                  className={buttonVariants({
                    variant: "outline",
                    size: "xs",
                    className: "gap-1",
                  })}
                >
                  <span>Inspect</span>
                  <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
