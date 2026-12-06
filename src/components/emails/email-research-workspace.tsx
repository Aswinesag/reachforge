"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Globe,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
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
import { Textarea } from "@/components/ui/textarea";
import {
  getDiscoveryMethodLabel,
  getDnsCheckStatusLabel,
  getEmailResearchStatusLabel,
} from "@/lib/email";
import { getSourceKindLabel } from "@/services/discovery/startup-discovery.service";
import {
  addEmailSourceEvidenceInputSchema,
  addFounderEmailInputSchema,
  applyDnsValidationToEmail,
  buildAdditionalEmailEvidence,
  buildFounderEmailRecord,
  createUpdatedResearchRecord,
  deriveStatusAfterEmailAdd,
  getEmailResearchRepository,
  mergeEmailResearchSnapshot,
  summarizeEmailResearchDataset,
  type EmailResearchOverlayState,
  type FounderEmailViewRow,
} from "@/services/email/email-repository";
import type { EmailFullValidationResult } from "@/services/email/email-validation.service";
import type {
  EmailDiscoveryMethod,
  EmailVerificationStatus,
  Founder,
  FounderEmail,
  FounderEmailResearchRecord,
  FounderEmailResearchStatus,
  SourceEvidence,
  SourceKind,
  Startup,
} from "@/types";

interface EmailResearchWorkspaceProps {
  startups: Startup[];
  founders: Founder[];
  seedEmails: FounderEmail[];
  seedEvidence: SourceEvidence[];
  seedResearchRecords: FounderEmailResearchRecord[];
  initialSelectedFounderId?: string;
  onOpenInStudio?: (founderId: string) => void;
}

function getResearchBadgeVariant(
  status: FounderEmailResearchStatus
): "verified" | "inferred" | "neutral" {
  switch (status) {
    case "public_email_found":
      return "verified";
    case "pattern_inferred":
    case "needs_manual_review":
      return "inferred";
    default:
      return "neutral";
  }
}

export function EmailResearchWorkspace({
  startups,
  founders,
  seedEmails,
  seedEvidence,
  seedResearchRecords,
  initialSelectedFounderId,
  onOpenInStudio,
}: EmailResearchWorkspaceProps) {
  const [overlay, setOverlay] = React.useState<EmailResearchOverlayState>({
    addedEmails: [],
    updatedEmailsById: {},
    addedEvidence: [],
    researchByFounderId: {},
  });
  const [loaded, setLoaded] = React.useState(false);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [methodFilter, setMethodFilter] = React.useState<
    EmailDiscoveryMethod | "all"
  >("all");
  const [verificationFilter, setVerificationFilter] = React.useState<
    EmailVerificationStatus | "all"
  >("all");
  const [researchFilter, setResearchFilter] = React.useState<
    FounderEmailResearchStatus | "all"
  >("all");

  const [selectedFounderId, setSelectedFounderId] = React.useState<string>(
    initialSelectedFounderId ?? "20000000-0000-4000-8000-000000000026"
  );

  const initialSelectedResearch = React.useMemo(
    () =>
      seedResearchRecords.find(
        (r) =>
          r.founderId ===
          (initialSelectedFounderId ?? "20000000-0000-4000-8000-000000000026")
      ),
    [seedResearchRecords, initialSelectedFounderId]
  );

  // Research workflow form state
  const [statusDraft, setStatusDraft] =
    React.useState<FounderEmailResearchStatus>(
      initialSelectedResearch?.researchStatus ?? "not_researched"
    );
  const [notesDraft, setNotesDraft] = React.useState(
    initialSelectedResearch?.researchNotes ?? ""
  );
  const [attemptLabel, setAttemptLabel] = React.useState("");
  const [attemptUrl, setAttemptUrl] = React.useState("");
  const [attemptOutcome, setAttemptOutcome] = React.useState("");

  // Add email manually form state
  const [showAddEmailForm, setShowAddEmailForm] = React.useState(false);
  const [newEmailAddress, setNewEmailAddress] = React.useState("");
  const [newDiscoveryMethod, setNewDiscoveryMethod] =
    React.useState<EmailDiscoveryMethod>("public_listed");
  const [newInferencePattern, setNewInferencePattern] = React.useState("");
  const [newSourceKind, setNewSourceKind] =
    React.useState<SourceKind>("company_website");
  const [newSourceUrl, setNewSourceUrl] = React.useState("");
  const [newSourceTitle, setNewSourceTitle] = React.useState("");
  const [newExcerpt, setNewExcerpt] = React.useState("");
  const [newConfidenceNote, setNewConfidenceNote] = React.useState("");

  // Add evidence to existing email form state
  const [evidenceTargetEmailId, setEvidenceTargetEmailId] = React.useState<
    string | null
  >(null);
  const [extraSourceKind, setExtraSourceKind] =
    React.useState<SourceKind>("company_website");
  const [extraSourceUrl, setExtraSourceUrl] = React.useState("");
  const [extraExcerpt, setExtraExcerpt] = React.useState("");
  const [extraConfidenceNote, setExtraConfidenceNote] = React.useState("");

  const [validatingEmailId, setValidatingEmailId] = React.useState<
    string | null
  >(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    const repo = getEmailResearchRepository();
    Promise.resolve(repo.loadOverlay()).then((initialOverlay) => {
      if (!active) return;
      setOverlay(initialOverlay);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const persistOverlay = (next: EmailResearchOverlayState) => {
    const repo = getEmailResearchRepository();
    repo.saveOverlay(next);
    setOverlay(next);
  };

  const snapshot = React.useMemo(
    () =>
      mergeEmailResearchSnapshot(
        {
          founders,
          emails: seedEmails,
          evidence: seedEvidence,
          researchRecords: seedResearchRecords,
        },
        overlay,
        "local_research"
      ),
    [founders, seedEmails, seedEvidence, seedResearchRecords, overlay]
  );

  const summary = React.useMemo(
    () =>
      summarizeEmailResearchDataset(
        founders,
        snapshot.emails,
        snapshot.researchByFounderId
      ),
    [founders, snapshot.emails, snapshot.researchByFounderId]
  );

  const startupMap = React.useMemo(
    () => new Map(startups.map((s) => [s.id, s])),
    [startups]
  );

  const rows = React.useMemo<FounderEmailViewRow[]>(() => {
    const emailEvidenceMap: Record<string, SourceEvidence[]> = {};
    for (const ev of snapshot.evidence) {
      if (ev.entityType === "founder_email" && ev.founderEmailId) {
        const list = emailEvidenceMap[ev.founderEmailId] ?? [];
        list.push(ev);
        emailEvidenceMap[ev.founderEmailId] = list;
      }
    }

    const list: FounderEmailViewRow[] = [];
    for (const founder of founders) {
      const startup = startupMap.get(founder.startupId);
      if (!startup) continue;

      const founderEmails = snapshot.emails.filter(
        (em) => em.founderId === founder.id
      );
      const research = snapshot.researchByFounderId[founder.id] ?? {
        founderId: founder.id,
        researchStatus: "not_researched" as const,
        researchNotes: null,
        attemptedSources: [],
        lastResearchedAt: null,
      };

      const evidenceByEmailId: Record<string, SourceEvidence[]> = {};
      for (const em of founderEmails) {
        evidenceByEmailId[em.id] = emailEvidenceMap[em.id] ?? [];
      }

      list.push({
        founder,
        startup,
        emails: founderEmails,
        evidenceByEmailId,
        research,
      });
    }
    return list;
  }, [founders, startupMap, snapshot]);

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (
        researchFilter !== "all" &&
        row.research.researchStatus !== researchFilter
      ) {
        return false;
      }

      if (methodFilter !== "all") {
        const hasMethod = row.emails.some(
          (em) => em.discoveryMethod === methodFilter
        );
        if (!hasMethod) return false;
      }

      if (verificationFilter !== "all") {
        const hasStatus = row.emails.some(
          (em) => em.verificationStatus === verificationFilter
        );
        if (!hasStatus) return false;
      }

      if (q.length > 0) {
        const haystack = [
          row.founder.fullName,
          row.founder.roleTitle,
          row.startup.name,
          row.startup.domain ?? "",
          ...row.emails.map((em) => em.emailAddress),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [rows, searchQuery, methodFilter, verificationFilter, researchFilter]);

  const selectedRow = React.useMemo(() => {
    return (
      filteredRows.find((r) => r.founder.id === selectedFounderId) ??
      rows.find((r) => r.founder.id === selectedFounderId) ??
      filteredRows[0] ??
      null
    );
  }, [filteredRows, rows, selectedFounderId]);

  const handleSelectFounder = (row: FounderEmailViewRow) => {
    setSelectedFounderId(row.founder.id);
    setStatusDraft(row.research.researchStatus);
    setNotesDraft(row.research.researchNotes ?? "");
    setFeedback(null);
    setShowAddEmailForm(false);
    setEvidenceTargetEmailId(null);
  };

  const handleSaveResearchState = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow) return;
    setFeedback(null);

    if (
      (attemptLabel.trim() !== "" || attemptOutcome.trim() !== "") &&
      (attemptLabel.trim() === "" || attemptOutcome.trim() === "")
    ) {
      setFeedback({
        type: "error",
        message:
          "Provide both Source Label and Attempt Outcome when logging a research attempt.",
      });
      return;
    }

    if (attemptUrl.trim() !== "") {
      try {
        const parsedUrl = new URL(attemptUrl.trim());
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
          throw new Error("Invalid protocol");
        }
      } catch {
        setFeedback({
          type: "error",
          message: "Attempt source URL must start with http:// or https://.",
        });
        return;
      }
    }

    const updatedRecord = createUpdatedResearchRecord({
      existing: selectedRow.research,
      researchStatus: statusDraft,
      researchNotes: notesDraft,
      newAttempt:
        attemptLabel.trim() !== "" && attemptOutcome.trim() !== ""
          ? {
              sourceLabel: attemptLabel,
              sourceUrl: attemptUrl.trim() || null,
              outcome: attemptOutcome,
            }
          : undefined,
    });

    persistOverlay({
      ...overlay,
      researchByFounderId: {
        ...overlay.researchByFounderId,
        [selectedRow.founder.id]: updatedRecord,
      },
    });

    setAttemptLabel("");
    setAttemptUrl("");
    setAttemptOutcome("");
    setFeedback({
      type: "success",
      message: `Saved research status (${getEmailResearchStatusLabel(updatedRecord.researchStatus)}) for ${selectedRow.founder.fullName}.`,
    });
  };

  const handleAddEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow) return;
    setFeedback(null);

    const candidateInput = {
      founderId: selectedRow.founder.id,
      startupId: selectedRow.startup.id,
      emailAddress: newEmailAddress,
      discoveryMethod: newDiscoveryMethod,
      inferencePattern:
        newDiscoveryMethod === "pattern_inferred"
          ? newInferencePattern
          : null,
      sourceKind:
        newDiscoveryMethod === "candidate_supplied"
          ? ("candidate_provided" as const)
          : newSourceKind,
      sourceUrl: newSourceUrl,
      sourceTitle: newSourceTitle,
      excerpt: newExcerpt,
      confidenceNote: newConfidenceNote,
    };

    const parsed = addFounderEmailInputSchema.safeParse(candidateInput);
    if (!parsed.success) {
      setFeedback({
        type: "error",
        message:
          parsed.error.issues[0]?.message ?? "Please check email form fields.",
      });
      return;
    }

    try {
      const { email, evidence } = buildFounderEmailRecord(
        parsed.data,
        snapshot.emails
      );
      const nextStatus = deriveStatusAfterEmailAdd(
        selectedRow.research.researchStatus,
        email.discoveryMethod
      );
      const updatedResearch = createUpdatedResearchRecord({
        existing: selectedRow.research,
        researchStatus: nextStatus,
        researchNotes: selectedRow.research.researchNotes,
      });

      persistOverlay({
        ...overlay,
        addedEmails: [...overlay.addedEmails, email],
        addedEvidence: [...overlay.addedEvidence, evidence],
        researchByFounderId: {
          ...overlay.researchByFounderId,
          [selectedRow.founder.id]: updatedResearch,
        },
      });

      setStatusDraft(nextStatus);
      setNewEmailAddress("");
      setNewInferencePattern("");
      setNewSourceUrl("");
      setNewSourceTitle("");
      setNewExcerpt("");
      setNewConfidenceNote("");
      setShowAddEmailForm(false);
      setFeedback({
        type: "success",
        message: `Added ${email.emailAddress} (${getDiscoveryMethodLabel(email.discoveryMethod)}). Run DNS MX check to inspect domain mail routing.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Could not add email record.",
      });
    }
  };

  const handleAddExtraEvidence = (e: React.FormEvent, email: FounderEmail) => {
    e.preventDefault();
    if (!selectedRow) return;
    setFeedback(null);

    const parsed = addEmailSourceEvidenceInputSchema.safeParse({
      founderEmailId: email.id,
      founderId: selectedRow.founder.id,
      startupId: selectedRow.startup.id,
      sourceKind: extraSourceKind,
      sourceUrl: extraSourceUrl,
      excerpt: extraExcerpt,
      confidenceNote: extraConfidenceNote,
    });

    if (!parsed.success) {
      setFeedback({
        type: "error",
        message:
          parsed.error.issues[0]?.message ?? "Invalid evidence fields.",
      });
      return;
    }

    const ev = buildAdditionalEmailEvidence(parsed.data);
    persistOverlay({
      ...overlay,
      addedEvidence: [...overlay.addedEvidence, ev],
    });

    setExtraSourceUrl("");
    setExtraExcerpt("");
    setExtraConfidenceNote("");
    setEvidenceTargetEmailId(null);
    setFeedback({
      type: "success",
      message: `Added source evidence to ${email.emailAddress}.`,
    });
  };

  const handleRevalidateEmail = async (email: FounderEmail) => {
    if (!selectedRow) return;
    setValidatingEmailId(email.id);
    setFeedback(null);

    const attachedEvidence = selectedRow.evidenceByEmailId[email.id] ?? [];
    const hasPublicSource =
      email.discoveryMethod === "public_listed" &&
      attachedEvidence.some((ev) => Boolean(ev.sourceUrl));

    try {
      const response = await fetch("/api/emails/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          founderId: email.founderId,
          emailAddress: email.emailAddress,
          discoveryMethod: email.discoveryMethod,
          hasPublicSourceEvidence: hasPublicSource,
        }),
      });

      const payload = (await response.json()) as
        | EmailFullValidationResult
        | { error: string };

      if (!response.ok || "error" in payload) {
        setFeedback({
          type: "error",
          message:
            "error" in payload
              ? payload.error
              : "Email validation request failed.",
        });
        return;
      }

      const updated = applyDnsValidationToEmail(email, {
        syntaxValid: payload.syntax.valid,
        dnsCheckStatus: payload.dns?.dnsCheckStatus ?? "not_checked",
        mxRecordsPresent: payload.dns?.mxRecordsPresent ?? null,
        mxHosts: payload.dns?.mxHosts ?? [],
        checkedAt: payload.checkedAt,
        verificationNotes: payload.verificationNotes,
        hasPublicSourceEvidence: hasPublicSource,
      });

      persistOverlay({
        ...overlay,
        updatedEmailsById: {
          ...overlay.updatedEmailsById,
          [email.id]: updated,
        },
      });

      setFeedback({
        type: "success",
        message: `Validated ${email.emailAddress}: ${getDnsCheckStatusLabel(updated.dnsCheckStatus)}. MX records do not prove mailbox existence.`,
      });
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while running syntax and DNS MX validation.",
      });
    } finally {
      setValidatingEmailId(null);
    }
  };

  const handleResetLocalEdits = () => {
    const repo = getEmailResearchRepository();
    repo.clearOverlay();
    setOverlay({
      addedEmails: [],
      updatedEmailsById: {},
      addedEvidence: [],
      researchByFounderId: {},
    });
    setFeedback({
      type: "success",
      message: "Reset local email research additions back to curated seed.",
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Summary */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-editorial text-2xl font-medium tracking-tight text-foreground">
              Founder Email Research &amp; Verification
            </h2>
            <Badge variant="neutral">Local Research Mode</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Provenance-tracked founder contact research across {summary.totalFounders}{" "}
            founders. Publicly listed emails, pattern inferences, and candidate
            entries are strictly separated. No sending is enabled in Phase 5.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={handleResetLocalEdits}
          disabled={!loaded}
        >
          <RotateCcw className="size-3" />
          <span>Reset Local Edits</span>
        </Button>
      </section>

      {/* Honest Metric Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Founders Researched</p>
            <p className="mt-1 font-mono text-xl font-semibold text-foreground">
              {summary.researchedFounders} / {summary.totalFounders}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {summary.noPublicEmailFoundCount} no public email ·{" "}
              {summary.needsManualReviewCount} manual review
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Email Records (Total)
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-foreground">
              {summary.totalEmailRecords}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {summary.publicEmailsFoundCount} public ·{" "}
              {summary.patternInferredCount} inferred ·{" "}
              {summary.candidateSuppliedCount} supplied
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Syntax Validated</p>
            <p className="mt-1 font-mono text-xl font-semibold text-foreground">
              {summary.syntaxValidCount} / {summary.totalEmailRecords}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Structural RFC-like syntax check
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Domains with Checked MX
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-foreground">
              {summary.mxValidDomainsCount}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Run Revalidate DNS per record (never proves mailbox)
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="email-search">
              Search founder, startup, or email
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                id="email-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Nithin, niramai.com..."
                className="pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-method-filter">Discovery method</Label>
            <select
              id="email-method-filter"
              value={methodFilter}
              onChange={(e) =>
                setMethodFilter(
                  e.target.value as EmailDiscoveryMethod | "all"
                )
              }
              className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-3 py-1.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
            >
              <option value="all">All methods</option>
              <option value="public_listed">Publicly listed</option>
              <option value="pattern_inferred">Pattern inferred</option>
              <option value="candidate_supplied">Candidate supplied</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-verification-filter">
              Verification status
            </Label>
            <select
              id="email-verification-filter"
              value={verificationFilter}
              onChange={(e) =>
                setVerificationFilter(
                  e.target.value as EmailVerificationStatus | "all"
                )
              }
              className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-3 py-1.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
            >
              <option value="all">All statuses</option>
              <option value="public_source_confirmed">
                Public source confirmed
              </option>
              <option value="domain_mx_valid">Domain MX valid</option>
              <option value="format_valid_only">Syntax valid only</option>
              <option value="domain_mx_missing">No domain MX</option>
              <option value="unverified">Unverified</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-research-filter">Research workflow</Label>
            <select
              id="email-research-filter"
              value={researchFilter}
              onChange={(e) =>
                setResearchFilter(
                  e.target.value as FounderEmailResearchStatus | "all"
                )
              }
              className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-3 py-1.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
            >
              <option value="all">All workflow states</option>
              <option value="public_email_found">Public email found</option>
              <option value="pattern_inferred">Pattern inferred</option>
              <option value="no_public_email_found">
                No public email found
              </option>
              <option value="needs_manual_review">Needs manual review</option>
              <option value="research_in_progress">Research in progress</option>
              <option value="not_researched">Not researched</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Master-Detail Research Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Directory List */}
        <div className="space-y-2.5 lg:col-span-5">
          {filteredRows.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-xs text-muted-foreground">
                No founders match the current email filters.
              </CardContent>
            </Card>
          ) : (
            filteredRows.map((row) => {
              const isSelected = selectedRow?.founder.id === row.founder.id;
              const emailEvidenceCount = Object.values(
                row.evidenceByEmailId
              ).reduce((sum, list) => sum + list.length, 0);

              return (
                <Card
                  key={row.founder.id}
                  onClick={() => handleSelectFounder(row)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? "border-primary ring-1 ring-primary/20"
                      : "hover:border-foreground/30"
                  }`}
                >
                  <CardHeader className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-sm">
                          {row.founder.fullName}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {row.founder.roleTitle} ·{" "}
                          <span className="font-medium text-foreground">
                            {row.startup.name}
                          </span>
                        </CardDescription>
                      </div>

                      <Badge
                        variant={getResearchBadgeVariant(
                          row.research.researchStatus
                        )}
                      >
                        {getEmailResearchStatusLabel(
                          row.research.researchStatus
                        )}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="font-mono">
                        {row.startup.domain ?? "no domain"}
                      </span>
                      <div className="flex items-center gap-2">
                        <span>
                          {row.emails.length} email
                          {row.emails.length === 1 ? "" : "s"}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <FileCheck2 className="size-3" />
                          {emailEvidenceCount} evidence
                        </span>
                      </div>
                    </div>
                  </CardHeader>
                </Card>
              );
            })
          )}
        </div>

        {/* Founder Email Detail Panel */}
        {selectedRow && (
          <div className="space-y-4 lg:col-span-7">
            {feedback && (
              <div
                role={feedback.type === "error" ? "alert" : "status"}
                className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
                  feedback.type === "error"
                    ? "border-destructive/30 bg-destructive/5 text-destructive"
                    : "border-status-verified-border bg-status-verified-bg text-status-verified-fg"
                }`}
              >
                {feedback.type === "error" ? (
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            <Card>
              <CardHeader className="border-b border-border">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-lg">
                        {selectedRow.founder.fullName}
                      </CardTitle>
                      <Badge
                        variant={getResearchBadgeVariant(
                          selectedRow.research.researchStatus
                        )}
                      >
                        {getEmailResearchStatusLabel(
                          selectedRow.research.researchStatus
                        )}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">
                      {selectedRow.founder.roleTitle} at{" "}
                      <Link
                        href={`/discover/${selectedRow.startup.slug}`}
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        {selectedRow.startup.name}
                      </Link>{" "}
                      ({selectedRow.startup.domain ?? "domain unknown"})
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {onOpenInStudio && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => onOpenInStudio(selectedRow.founder.id)}
                      >
                        Open in Studio
                      </Button>
                    )}
                    <Link
                      href={`/founders/${selectedRow.founder.id}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "xs",
                      })}
                    >
                      Founder Profile
                    </Link>
                    <Button
                      type="button"
                      size="xs"
                      onClick={() => setShowAddEmailForm((prev) => !prev)}
                    >
                      <Plus className="size-3.5" />
                      <span>Add Email Manually</span>
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 pt-5">
                {/* Add Email Manually Form */}
                {showAddEmailForm && (
                  <form
                    onSubmit={handleAddEmailSubmit}
                    noValidate
                    className="space-y-4 rounded-lg border border-border bg-surface-subtle/50 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                        Add Email Record with Provenance
                      </h3>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setShowAddEmailForm(false)}
                      >
                        Cancel
                      </Button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="new-email-address">
                          Email address *
                        </Label>
                        <Input
                          id="new-email-address"
                          type="email"
                          value={newEmailAddress}
                          onChange={(e) => setNewEmailAddress(e.target.value)}
                          placeholder={`e.g. name@${selectedRow.startup.domain ?? "company.com"}`}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="new-discovery-method">
                          Discovery method *
                        </Label>
                        <select
                          id="new-discovery-method"
                          value={newDiscoveryMethod}
                          onChange={(e) =>
                            setNewDiscoveryMethod(
                              e.target.value as EmailDiscoveryMethod
                            )
                          }
                          className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-3 py-1.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
                        >
                          <option value="public_listed">Publicly listed</option>
                          <option value="pattern_inferred">
                            Pattern inferred
                          </option>
                          <option value="candidate_supplied">
                            Candidate supplied
                          </option>
                        </select>
                      </div>
                    </div>

                    {newDiscoveryMethod === "pattern_inferred" && (
                      <div className="space-y-1">
                        <Label htmlFor="new-inference-pattern">
                          Documented inference pattern *
                        </Label>
                        <Input
                          id="new-inference-pattern"
                          value={newInferencePattern}
                          onChange={(e) =>
                            setNewInferencePattern(e.target.value)
                          }
                          placeholder="e.g. first@domain (observed on team contact page)"
                        />
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="new-source-kind">Source kind</Label>
                        <select
                          id="new-source-kind"
                          value={
                            newDiscoveryMethod === "candidate_supplied"
                              ? "candidate_provided"
                              : newSourceKind
                          }
                          disabled={newDiscoveryMethod === "candidate_supplied"}
                          onChange={(e) =>
                            setNewSourceKind(e.target.value as SourceKind)
                          }
                          className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-sm text-foreground disabled:opacity-60"
                        >
                          <option value="company_website">
                            Official website
                          </option>
                          <option value="official_blog">Official blog</option>
                          <option value="public_directory">
                            Public directory / speaker bio
                          </option>
                          <option value="press_release">Press release</option>
                          <option value="github_profile">GitHub profile</option>
                          <option value="linkedin_public">
                            Public LinkedIn
                          </option>
                          <option value="candidate_provided">
                            Candidate provided
                          </option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="new-source-url">
                          Source URL{" "}
                          {newDiscoveryMethod === "public_listed"
                            ? "*"
                            : "(optional)"}
                        </Label>
                        <Input
                          id="new-source-url"
                          type="url"
                          value={newSourceUrl}
                          onChange={(e) => setNewSourceUrl(e.target.value)}
                          placeholder="https://..."
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="new-source-title">
                        Source title (optional)
                      </Label>
                      <Input
                        id="new-source-title"
                        value={newSourceTitle}
                        onChange={(e) => setNewSourceTitle(e.target.value)}
                        placeholder="e.g. Company Contact Disclosure / Conference Speaker Bio"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="new-excerpt">
                        Supporting excerpt / basis *
                      </Label>
                      <Textarea
                        id="new-excerpt"
                        rows={2}
                        value={newExcerpt}
                        onChange={(e) => setNewExcerpt(e.target.value)}
                        placeholder="Quote or factual basis explaining where this address or pattern was observed."
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="new-confidence-note">
                        Confidence note (optional)
                      </Label>
                      <Input
                        id="new-confidence-note"
                        value={newConfidenceNote}
                        onChange={(e) => setNewConfidenceNote(e.target.value)}
                        placeholder="Any caveats or verification limitations"
                      />
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" size="sm">
                        <Save className="size-3.5" />
                        <span>Save Email Record</span>
                      </Button>
                    </div>
                  </form>
                )}

                {/* Email Records List or Explicit Empty State */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      Email Records ({selectedRow.emails.length})
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      MX checks confirm domain routing only—never mailbox
                      existence
                    </span>
                  </div>

                  {selectedRow.emails.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border bg-surface-subtle/50 p-5 text-center text-xs">
                      <Mail className="mx-auto size-5 text-muted-foreground" />
                      <p className="mt-2 font-medium text-foreground">
                        {selectedRow.research.researchStatus ===
                        "no_public_email_found"
                          ? "No public email found (researched)"
                          : "No email records recorded yet"}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {selectedRow.research.researchNotes ??
                          "Use Add Email Manually to record a publicly listed, pattern-inferred, or candidate-supplied address with provenance."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedRow.emails.map((email) => {
                        const attachedEvidence =
                          selectedRow.evidenceByEmailId[email.id] ?? [];
                        const isRevalidating = validatingEmailId === email.id;

                        return (
                          <div
                            key={email.id}
                            className="space-y-3 rounded-lg border border-border bg-card p-4 text-xs"
                          >
                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                              <div className="space-y-1">
                                <p className="font-mono text-sm font-semibold text-foreground">
                                  {email.emailAddress}
                                </p>
                                {/* Separate transparent badges — never collapsed into one */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant={
                                      email.discoveryMethod === "public_listed"
                                        ? "verified"
                                        : email.discoveryMethod ===
                                            "pattern_inferred"
                                          ? "inferred"
                                          : "neutral"
                                    }
                                  >
                                    {getDiscoveryMethodLabel(
                                      email.discoveryMethod
                                    )}
                                  </Badge>

                                  <Badge
                                    variant={
                                      email.syntaxValid ? "verified" : "outline"
                                    }
                                  >
                                    {email.syntaxValid
                                      ? "Syntax valid"
                                      : "Syntax invalid"}
                                  </Badge>

                                  <Badge
                                    variant={
                                      email.dnsCheckStatus === "mx_found"
                                        ? "verified"
                                        : email.dnsCheckStatus === "no_mx" ||
                                            email.dnsCheckStatus ===
                                              "dns_error" ||
                                            email.dnsCheckStatus === "timeout"
                                          ? "inferred"
                                          : "neutral"
                                    }
                                  >
                                    <Globe className="size-3" />
                                    <span>
                                      {getDnsCheckStatusLabel(
                                        email.dnsCheckStatus
                                      )}
                                    </span>
                                  </Badge>

                                  {email.verificationStatus ===
                                    "public_source_confirmed" && (
                                    <Badge variant="verified">
                                      Public source confirmed
                                    </Badge>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  disabled={isRevalidating}
                                  onClick={() => handleRevalidateEmail(email)}
                                >
                                  {isRevalidating ? (
                                    <>
                                      <Loader2 className="size-3 animate-spin" />
                                      <span>Checking DNS...</span>
                                    </>
                                  ) : (
                                    <>
                                      <RefreshCw className="size-3" />
                                      <span>Revalidate Syntax &amp; DNS</span>
                                    </>
                                  )}
                                </Button>

                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  onClick={() =>
                                    setEvidenceTargetEmailId(
                                      evidenceTargetEmailId === email.id
                                        ? null
                                        : email.id
                                    )
                                  }
                                >
                                  <Plus className="size-3" />
                                  <span>Add Evidence</span>
                                </Button>
                              </div>
                            </div>

                            {email.inferencePattern && (
                              <p className="rounded bg-status-inferred-bg/60 px-2.5 py-1.5 text-[11px] text-status-inferred-fg">
                                <strong>Inference basis:</strong>{" "}
                                {email.inferencePattern}
                              </p>
                            )}

                            {email.mxHosts.length > 0 && (
                              <p className="text-[11px] text-muted-foreground">
                                <strong>MX Hosts:</strong>{" "}
                                <span className="font-mono text-foreground">
                                  {email.mxHosts.join(", ")}
                                </span>{" "}
                                (checked{" "}
                                {email.mxCheckedAt
                                  ? new Date(
                                      email.mxCheckedAt
                                    ).toLocaleString()
                                  : "now"}
                                )
                              </p>
                            )}

                            {email.verificationNotes && (
                              <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                                <span>{email.verificationNotes}</span>
                              </p>
                            )}

                            {evidenceTargetEmailId === email.id && (
                              <form
                                onSubmit={(e) =>
                                  handleAddExtraEvidence(e, email)
                                }
                                className="space-y-2.5 rounded-md border border-border bg-surface-subtle/50 p-3"
                              >
                                <p className="font-medium text-foreground">
                                  Attach Additional Source Evidence
                                </p>
                                <div className="grid gap-2 sm:grid-cols-2">
                                  <select
                                    aria-label="Evidence source kind"
                                    value={extraSourceKind}
                                    onChange={(e) =>
                                      setExtraSourceKind(
                                        e.target.value as SourceKind
                                      )
                                    }
                                    className="flex h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs"
                                  >
                                    <option value="company_website">
                                      Official website
                                    </option>
                                    <option value="public_directory">
                                      Public directory
                                    </option>
                                    <option value="press_release">
                                      Press release
                                    </option>
                                    <option value="github_profile">
                                      GitHub profile
                                    </option>
                                    <option value="candidate_provided">
                                      Candidate provided
                                    </option>
                                  </select>
                                  <Input
                                    type="url"
                                    value={extraSourceUrl}
                                    onChange={(e) =>
                                      setExtraSourceUrl(e.target.value)
                                    }
                                    placeholder="https://... (optional)"
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <Textarea
                                  rows={2}
                                  value={extraExcerpt}
                                  onChange={(e) =>
                                    setExtraExcerpt(e.target.value)
                                  }
                                  placeholder="Supporting excerpt..."
                                  className="text-xs"
                                />
                                <Input
                                  value={extraConfidenceNote}
                                  onChange={(e) =>
                                    setExtraConfidenceNote(e.target.value)
                                  }
                                  placeholder="Confidence note (optional)"
                                  className="h-8 text-xs"
                                />
                                <div className="flex justify-end gap-2">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    onClick={() =>
                                      setEvidenceTargetEmailId(null)
                                    }
                                  >
                                    Cancel
                                  </Button>
                                  <Button type="submit" size="xs">
                                    Save Evidence
                                  </Button>
                                </div>
                              </form>
                            )}

                            {/* Attached Email Provenance */}
                            <div className="space-y-1.5 border-t border-border pt-2.5">
                              <p className="text-[11px] font-medium text-foreground">
                                Provenance Records ({attachedEvidence.length})
                              </p>
                              {attachedEvidence.length === 0 ? (
                                <p className="text-[11px] text-destructive">
                                  Missing source evidence record.
                                </p>
                              ) : (
                                attachedEvidence.map((ev) => (
                                  <div
                                    key={ev.id}
                                    className="space-y-1 rounded border border-border bg-surface-subtle/40 p-2.5 text-[11px]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        <Badge variant="outline">
                                          {getSourceKindLabel(ev.sourceKind)}
                                        </Badge>
                                        <span className="font-medium text-foreground">
                                          {ev.sourceTitle ?? "Email evidence"}
                                        </span>
                                      </div>
                                      <span className="font-mono text-muted-foreground">
                                        {new Date(
                                          ev.capturedAt
                                        ).toLocaleDateString()}
                                      </span>
                                    </div>
                                    <p className="text-muted-foreground">
                                      {ev.excerpt}
                                    </p>
                                    {ev.sourceUrl && (
                                      <a
                                        href={ev.sourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 break-all font-mono text-foreground underline underline-offset-4"
                                      >
                                        <span>{ev.sourceUrl}</span>
                                        <ExternalLink className="size-3 shrink-0" />
                                      </a>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Research Workflow State & Attempts */}
                <form
                  onSubmit={handleSaveResearchState}
                  className="space-y-4 border-t border-border pt-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      Founder Research Workflow &amp; Audit Log
                    </h3>
                    {selectedRow.research.lastResearchedAt && (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Updated{" "}
                        {new Date(
                          selectedRow.research.lastResearchedAt
                        ).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="workflow-status">Research state</Label>
                      <select
                        id="workflow-status"
                        value={statusDraft}
                        onChange={(e) =>
                          setStatusDraft(
                            e.target.value as FounderEmailResearchStatus
                          )
                        }
                        className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-3 py-1.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
                      >
                        <option value="not_researched">Not researched</option>
                        <option value="research_in_progress">
                          Research in progress
                        </option>
                        <option value="public_email_found">
                          Public email found
                        </option>
                        <option value="pattern_inferred">
                          Pattern inferred
                        </option>
                        <option value="no_public_email_found">
                          No public email found
                        </option>
                        <option value="needs_manual_review">
                          Needs manual review
                        </option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="attempt-label">
                        Log research attempt (source checked)
                      </Label>
                      <Input
                        id="attempt-label"
                        value={attemptLabel}
                        onChange={(e) => setAttemptLabel(e.target.value)}
                        placeholder="e.g. Official team page / GitHub commits"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="attempt-url">
                        Attempt source URL (optional)
                      </Label>
                      <Input
                        id="attempt-url"
                        type="url"
                        value={attemptUrl}
                        onChange={(e) => setAttemptUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="attempt-outcome">Attempt outcome</Label>
                      <Input
                        id="attempt-outcome"
                        value={attemptOutcome}
                        onChange={(e) => setAttemptOutcome(e.target.value)}
                        placeholder="e.g. Only role emails found / No pattern published"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="workflow-notes">Research notes</Label>
                    <Textarea
                      id="workflow-notes"
                      rows={2}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder="Document sources checked, observed patterns, or why no email was recorded..."
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" variant="outline" size="sm">
                      <Save className="size-3.5" />
                      <span>Save Research Log</span>
                    </Button>
                  </div>

                  {selectedRow.research.attemptedSources.length > 0 && (
                    <div className="space-y-2 border-t border-border pt-3 text-xs">
                      <p className="font-medium text-foreground">
                        Attempted Sources (
                        {selectedRow.research.attemptedSources.length})
                      </p>
                      <div className="space-y-1.5">
                        {selectedRow.research.attemptedSources.map(
                          (attempt) => (
                            <div
                              key={attempt.id}
                              className="flex flex-col justify-between gap-1 rounded border border-border bg-surface-subtle/40 px-3 py-2 sm:flex-row sm:items-center"
                            >
                              <div>
                                <span className="font-medium text-foreground">
                                  {attempt.sourceLabel}:{" "}
                                </span>
                                <span className="text-muted-foreground">
                                  {attempt.outcome}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                                {attempt.sourceUrl && (
                                  <a
                                    href={attempt.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline underline-offset-4"
                                  >
                                    URL
                                  </a>
                                )}
                                <span>
                                  {new Date(
                                    attempt.checkedAt
                                  ).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
