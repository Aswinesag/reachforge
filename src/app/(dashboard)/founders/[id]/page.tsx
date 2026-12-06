import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  MapPin,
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
import { Skeleton } from "@/components/ui/skeleton";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";
import {
  getResearchStatusLabel,
  getSourceKindLabel,
  getStageLabel,
} from "@/services/discovery/startup-discovery.service";
import { getCuratedFounderDetail } from "@/services/research/founder-research.service";

export function generateStaticParams() {
  const { founders } = loadCuratedCatalog();
  return founders.map((founder) => ({ id: founder.id }));
}

export default function FounderProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <FounderProfileContent params={params} />
    </Suspense>
  );
}

async function FounderProfileContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = getCuratedFounderDetail(id);

  if (!detail) {
    notFound();
  }

  const { founder, startup, evidence, startupEvidence, coFounders } = detail;
  const hasPublicLinks = Boolean(
    founder.linkedinUrl ||
      founder.githubUrl ||
      founder.xHandle ||
      founder.personalSiteUrl
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/discover/${startup.slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to {startup.name}</span>
        </Link>

        <Link
          href="/research"
          className="text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          All Researched Founders
        </Link>
      </div>

      {/* Founder Header Card */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-editorial text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
                  {founder.fullName}
                </h2>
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
                  <span>{getResearchStatusLabel(founder.researchStatus)}</span>
                </Badge>
              </div>
              <p className="text-sm font-medium text-muted-foreground">
                {founder.roleTitle} at{" "}
                <Link
                  href={`/discover/${startup.slug}`}
                  className="text-foreground underline underline-offset-4"
                >
                  {startup.name}
                </Link>
              </p>
            </div>

            <Link
              href={`/discover/${startup.slug}`}
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "gap-1.5 shrink-0",
              })}
            >
              <Building2 className="size-3.5" />
              <span>View {startup.name}</span>
            </Link>
          </div>

          {founder.bioSummary && (
            <p className="max-w-3xl text-sm leading-relaxed text-foreground">
              {founder.bioSummary}
            </p>
          )}
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-md border border-border bg-surface-subtle/60 p-3">
              <p className="text-muted-foreground">Associated Startup</p>
              <p className="mt-1 font-medium text-foreground">
                <Link
                  href={`/discover/${startup.slug}`}
                  className="underline underline-offset-4"
                >
                  {startup.name}
                </Link>{" "}
                · {startup.industry}
              </p>
            </div>

            <div className="rounded-md border border-border bg-surface-subtle/60 p-3">
              <p className="text-muted-foreground">Startup Location &amp; Stage</p>
              <p className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
                <MapPin className="size-3.5 text-muted-foreground" />
                <span>
                  {startup.hqCity ?? startup.country}
                  {startup.stage !== "unknown"
                    ? ` · ${getStageLabel(startup.stage)}`
                    : ""}
                </span>
              </p>
            </div>

            <div className="rounded-md border border-border bg-surface-subtle/60 p-3">
              <p className="text-muted-foreground">Last Researched</p>
              <p className="mt-1 flex items-center gap-1.5 font-mono font-medium text-foreground">
                <Calendar className="size-3.5 text-muted-foreground" />
                <span>
                  {founder.lastResearchedAt
                    ? new Date(founder.lastResearchedAt).toLocaleDateString()
                    : "Not recorded"}
                </span>
              </p>
            </div>
          </div>

          {/* Background & Public Links */}
          <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
            <div className="space-y-3 text-xs">
              <h3 className="font-semibold text-foreground">
                Verified Background &amp; Experience
              </h3>

              <div className="space-y-2">
                <div className="flex items-start gap-2">
                  <Briefcase className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <div>
                    <span className="font-medium text-foreground">
                      Prior companies:{" "}
                    </span>
                    <span className="text-muted-foreground">
                      {founder.priorCompanies.length > 0
                        ? founder.priorCompanies.join(", ")
                        : "Not established in cited sources"}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <GraduationCap className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <div>
                    <span className="font-medium text-foreground">
                      Education:{" "}
                    </span>
                    <span className="text-muted-foreground">
                      {founder.educationSummary ??
                        "Not established in cited sources"}
                    </span>
                  </div>
                </div>
              </div>

              {founder.backgroundTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {founder.backgroundTags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <h3 className="font-semibold text-foreground">
                Public Professional Links
              </h3>
              {hasPublicLinks ? (
                <div className="flex flex-wrap gap-2">
                  {founder.linkedinUrl && (
                    <a
                      href={founder.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({
                        variant: "outline",
                        size: "xs",
                        className: "gap-1",
                      })}
                    >
                      <span>LinkedIn</span>
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                  {founder.githubUrl && (
                    <a
                      href={founder.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({
                        variant: "outline",
                        size: "xs",
                        className: "gap-1",
                      })}
                    >
                      <span>GitHub</span>
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                  {founder.personalSiteUrl && (
                    <a
                      href={founder.personalSiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({
                        variant: "outline",
                        size: "xs",
                        className: "gap-1",
                      })}
                    >
                      <span>Personal Site</span>
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                  {founder.xHandle && (
                    <Badge variant="outline">X: {founder.xHandle}</Badge>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  No direct public LinkedIn, GitHub, or personal site URL was
                  verified for this founder.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-subtle/50 p-3 text-[11px] text-muted-foreground">
                <span>
                  Review email provenance or compose a grounded outreach draft
                  for {founder.fullName}.
                </span>
                <Link
                  href={`/emails?founderId=${founder.id}`}
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Open in Email Studio
                </Link>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Founder Evidence */}
      <Card>
        <CardHeader>
          <CardTitle>Founder Source Evidence ({evidence.length})</CardTitle>
          <CardDescription>
            Sources attributing {founder.fullName}&apos;s role and background at{" "}
            {startup.name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {evidence.map((ev) => (
            <div
              key={ev.id}
              className="space-y-1.5 rounded-md border border-border bg-surface-subtle/50 p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {getSourceKindLabel(ev.sourceKind)}
                  </Badge>
                  <span className="font-medium text-foreground">
                    {ev.sourceTitle ?? "Source record"}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Captured {new Date(ev.capturedAt).toLocaleDateString()}
                </span>
              </div>

              <p className="leading-relaxed text-muted-foreground">
                {ev.excerpt}
              </p>

              {ev.confidenceNote && (
                <p className="text-[11px] text-muted-foreground">
                  Note: {ev.confidenceNote}
                </p>
              )}

              {ev.sourceUrl && (
                <a
                  href={ev.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 break-all font-mono text-[11px] text-foreground underline underline-offset-4"
                >
                  <span>{ev.sourceUrl}</span>
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              )}
            </div>
          ))}

          {startupEvidence.length > 0 && (
            <p className="pt-1 text-xs text-muted-foreground">
              Company-level provenance ({startupEvidence.length} record
              {startupEvidence.length === 1 ? "" : "s"}) is also available on the{" "}
              <Link
                href={`/discover/${startup.slug}`}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {startup.name} profile
              </Link>
              .
            </p>
          )}
        </CardContent>
      </Card>

      {/* Co-Founders */}
      {coFounders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Co-Founders at {startup.name}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {coFounders.map((co) => (
              <Link
                key={co.id}
                href={`/founders/${co.id}`}
                className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-subtle/50 p-3 text-xs transition-colors hover:bg-muted/70"
              >
                <div>
                  <p className="font-medium text-foreground">{co.fullName}</p>
                  <p className="text-muted-foreground">{co.roleTitle}</p>
                </div>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
