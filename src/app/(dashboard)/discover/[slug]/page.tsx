import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  ExternalLink,
  FileCheck2,
  Globe,
  MapPin,
  Users,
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
  getCuratedStartupDetail,
  getResearchStatusLabel,
  getSourceKindLabel,
  getStageLabel,
} from "@/services/discovery/startup-discovery.service";

export function generateStaticParams() {
  const { startups } = loadCuratedCatalog();
  return startups.map((startup) => ({ slug: startup.slug }));
}

export default function StartupDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <StartupDetailContent params={params} />
    </Suspense>
  );
}

async function StartupDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = getCuratedStartupDetail(slug);

  if (!detail) {
    notFound();
  }

  const {
    startup,
    founders,
    evidence,
    founderEvidenceById,
    completenessPercentage,
  } = detail;

  const isCorroborated = startup.researchStatus === "corroborated";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to Startup Discovery</span>
        </Link>
      </div>

      {/* Company Overview */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-editorial text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
                  {startup.name}
                </h2>
                {startup.stage !== "unknown" && (
                  <Badge variant="outline">
                    {getStageLabel(startup.stage)}
                  </Badge>
                )}
                <Badge variant={isCorroborated ? "verified" : "neutral"}>
                  <FileCheck2 className="size-3" />
                  <span>{getResearchStatusLabel(startup.researchStatus)}</span>
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {startup.industry}
                {startup.subSector ? ` · ${startup.subSector}` : ""}
              </p>
            </div>

            {startup.websiteUrl && (
              <a
                href={startup.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "gap-1.5 shrink-0",
                })}
              >
                <Globe className="size-3.5" />
                <span>Visit {startup.domain ?? "Website"}</span>
                <ExternalLink className="size-3" />
              </a>
            )}
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-foreground">
            {startup.shortDescription ?? "No verified description recorded."}
          </p>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border border-border bg-surface-subtle/60 p-3">
              <p className="text-muted-foreground">Headquarters</p>
              <p className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
                <MapPin className="size-3.5 text-muted-foreground" />
                <span>
                  {startup.hqCity
                    ? `${startup.hqCity}, ${startup.country}`
                    : startup.country}
                </span>
              </p>
            </div>

            <div className="rounded-md border border-border bg-surface-subtle/60 p-3">
              <p className="text-muted-foreground">Domain</p>
              <p className="mt-1 font-mono font-medium text-foreground">
                {startup.domain ?? "Unknown"}
              </p>
            </div>

            <div className="rounded-md border border-border bg-surface-subtle/60 p-3">
              <p className="text-muted-foreground">Founded</p>
              <p className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
                <Building2 className="size-3.5 text-muted-foreground" />
                <span>{startup.foundedYear ?? "Not established"}</span>
              </p>
            </div>

            <div className="rounded-md border border-border bg-surface-subtle/60 p-3">
              <p className="text-muted-foreground">Last Researched</p>
              <p className="mt-1 flex items-center gap-1.5 font-mono font-medium text-foreground">
                <Calendar className="size-3.5 text-muted-foreground" />
                <span>
                  {startup.lastVerifiedAt
                    ? new Date(startup.lastVerifiedAt).toLocaleDateString()
                    : "Not recorded"}
                </span>
              </p>
            </div>
          </div>

          <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-foreground">
                Verified Stack / Domain Signals
              </p>
              {startup.techStack.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {startup.techStack.map((tech) => (
                    <Badge key={tech} variant="outline">
                      {tech}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No verified tech stack tags recorded from cited sources.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-foreground">
                Research Completeness
              </p>
              <p className="text-xs text-muted-foreground">
                <span className="font-mono font-semibold text-foreground">
                  {completenessPercentage}%
                </span>{" "}
                of tracked startup &amp; provenance fields populated across{" "}
                {evidence.length} startup source{evidence.length === 1 ? "" : "s"}.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Researched Founders */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground">
              Researched Founders ({founders.length})
            </h3>
          </div>
          <Link
            href="/emails?tab=research"
            className="text-xs font-medium text-foreground underline underline-offset-4"
          >
            Verify emails in Email Studio
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {founders.map((founder) => {
            const fEvidence = founderEvidenceById[founder.id] ?? [];
            return (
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
                        {founder.roleTitle}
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
                      {getResearchStatusLabel(founder.researchStatus)}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  {founder.bioSummary && (
                    <p className="leading-relaxed text-muted-foreground">
                      {founder.bioSummary}
                    </p>
                  )}

                  {founder.priorCompanies.length > 0 && (
                    <div>
                      <span className="font-medium text-foreground">
                        Prior background:{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {founder.priorCompanies.join(", ")}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {founder.linkedinUrl ? (
                        <a
                          href={founder.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4"
                        >
                          <span>LinkedIn</span>
                          <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">
                          {fEvidence.length} source
                          {fEvidence.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/founders/${founder.id}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "xs",
                        className: "gap-1",
                      })}
                    >
                      <span>Founder Profile</span>
                      <ArrowRight className="size-3" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Source Evidence */}
      <Card>
        <CardHeader>
          <CardTitle>Startup Source Evidence ({evidence.length})</CardTitle>
          <CardDescription>
            Primary and corroborating sources supporting company information
            and stage.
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
        </CardContent>
      </Card>
    </div>
  );
}
