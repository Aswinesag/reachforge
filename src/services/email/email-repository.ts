import { z } from "zod";
import {
  resolveVerificationStatus,
  validateEmailSyntax,
} from "../../lib/email/validation";
import { createBrowserSupabaseClient } from "../../lib/supabase/client";
import { isSupabaseConfigured } from "../../lib/supabase/config";
import type {
  DnsCheckStatus,
  EmailDiscoveryMethod,
  FounderEmailResearchStatus,
  SourceKind,
} from "../../types/database";
import {
  emailResearchAttemptSchema,
  founderEmailResearchRecordSchema,
  founderEmailResearchStatusSchema,
  founderEmailSchema,
  sourceEvidenceSchema,
  type EmailResearchAttempt,
  type Founder,
  type FounderEmail,
  type FounderEmailResearchRecord,
  type SourceEvidence,
  type Startup,
} from "../../types/domain";

export const addFounderEmailInputSchema = z
  .object({
    founderId: z.string().uuid(),
    startupId: z.string().uuid(),
    emailAddress: z.string().trim().min(1, "Email address is required."),
    discoveryMethod: z.enum([
      "public_listed",
      "pattern_inferred",
      "candidate_supplied",
    ]),
    inferencePattern: z.string().trim().nullable().optional(),
    sourceKind: z.enum([
      "company_website",
      "official_blog",
      "linkedin_public",
      "github_profile",
      "press_release",
      "investor_directory",
      "dns_mx_record",
      "public_directory",
      "candidate_provided",
    ]),
    sourceUrl: z
      .string()
      .trim()
      .refine(
        (val) => {
          if (val === "") return true;
          try {
            const u = new URL(val);
            return u.protocol === "http:" || u.protocol === "https:";
          } catch {
            return false;
          }
        },
        { message: "Source URL must be a valid http:// or https:// URL." }
      )
      .optional(),
    sourceTitle: z.string().trim().optional(),
    excerpt: z.string().trim().min(1, "Supporting excerpt or basis is required."),
    confidenceNote: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    const syntax = validateEmailSyntax(data.emailAddress);
    if (!syntax.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["emailAddress"],
        message: syntax.reason ?? "Invalid email syntax.",
      });
    }

    if (
      data.discoveryMethod === "public_listed" &&
      (!data.sourceUrl || data.sourceUrl.trim() === "")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sourceUrl"],
        message: "Publicly listed emails require an exact source URL.",
      });
    }

    if (
      data.discoveryMethod === "pattern_inferred" &&
      (!data.inferencePattern || data.inferencePattern.trim() === "")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["inferencePattern"],
        message:
          "Pattern-inferred emails must document the email convention (e.g. first@domain).",
      });
    }
  });

export const addEmailSourceEvidenceInputSchema = z.object({
  founderEmailId: z.string().uuid(),
  founderId: z.string().uuid(),
  startupId: z.string().uuid(),
  sourceKind: sourceEvidenceSchema.shape.sourceKind,
  sourceUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (val === "") return true;
        try {
          const u = new URL(val);
          return u.protocol === "http:" || u.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Source URL must be a valid http:// or https:// URL." }
    )
    .optional(),
  sourceTitle: z.string().trim().optional(),
  excerpt: z.string().trim().min(1, "Supporting excerpt is required."),
  confidenceNote: z.string().trim().optional(),
});

export type AddFounderEmailInput = z.infer<typeof addFounderEmailInputSchema>;
export type AddEmailSourceEvidenceInput = z.infer<
  typeof addEmailSourceEvidenceInputSchema
>;

export interface EmailResearchOverlayState {
  addedEmails: FounderEmail[];
  updatedEmailsById: Record<string, FounderEmail>;
  addedEvidence: SourceEvidence[];
  researchByFounderId: Record<string, FounderEmailResearchRecord>;
}

export interface EmailResearchSnapshot {
  emails: FounderEmail[];
  evidence: SourceEvidence[];
  researchByFounderId: Record<string, FounderEmailResearchRecord>;
  mode: "local_research" | "supabase";
}

export interface EmailResearchSummary {
  totalFounders: number;
  researchedFounders: number;
  notResearchedFounders: number;
  publicEmailsFoundCount: number;
  patternInferredCount: number;
  candidateSuppliedCount: number;
  totalEmailRecords: number;
  syntaxValidCount: number;
  mxValidDomainsCount: number;
  noPublicEmailFoundCount: number;
  needsManualReviewCount: number;
}

const LOCAL_EMAIL_OVERLAY_KEY = "reachforge.founder_email_research.v1";

const overlaySchema = z.object({
  addedEmails: z.array(founderEmailSchema).default([]),
  updatedEmailsById: z.record(z.string(), founderEmailSchema).default({}),
  addedEvidence: z.array(sourceEvidenceSchema).default([]),
  researchByFounderId: z
    .record(z.string(), founderEmailResearchRecordSchema)
    .default({}),
});

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const hex = Math.floor(Math.random() * 0xffffffffffff)
    .toString(16)
    .padStart(12, "0");
  return `50000000-0000-4000-8000-${hex}`;
}

export function hasDuplicateFounderEmail(
  existingEmails: readonly FounderEmail[],
  founderId: string,
  emailAddress: string
): boolean {
  const normalized = emailAddress.trim().toLowerCase();
  return existingEmails.some(
    (item) =>
      item.founderId === founderId &&
      item.emailAddress.trim().toLowerCase() === normalized
  );
}

export function buildFounderEmailRecord(
  input: AddFounderEmailInput,
  existingEmails: readonly FounderEmail[],
  now = new Date().toISOString()
): { email: FounderEmail; evidence: SourceEvidence } {
  const validated = addFounderEmailInputSchema.parse(input);
  const syntax = validateEmailSyntax(validated.emailAddress);

  if (!syntax.valid || !syntax.normalizedEmail || !syntax.domain) {
    throw new Error(syntax.reason ?? "Invalid email address.");
  }

  if (
    hasDuplicateFounderEmail(
      existingEmails,
      validated.founderId,
      syntax.normalizedEmail
    )
  ) {
    throw new Error(
      `Duplicate email "${syntax.normalizedEmail}" already exists for this founder.`
    );
  }

  const emailId = makeUuid();
  const evidenceId = makeUuid();
  const isPublic = validated.discoveryMethod === "public_listed";
  const hasPublicSource = Boolean(
    isPublic && validated.sourceUrl && validated.excerpt
  );

  const verificationStatus = resolveVerificationStatus({
    syntaxValid: true,
    discoveryMethod: validated.discoveryMethod,
    hasPublicSourceEvidence: hasPublicSource,
    dnsCheckStatus: "not_checked",
  });

  const email: FounderEmail = founderEmailSchema.parse({
    id: emailId,
    founderId: validated.founderId,
    emailAddress: syntax.normalizedEmail,
    domain: syntax.domain,
    discoveryMethod: validated.discoveryMethod,
    isPublic,
    inferencePattern:
      validated.discoveryMethod === "pattern_inferred"
        ? validated.inferencePattern?.trim() || null
        : null,
    verificationStatus,
    mxRecordsPresent: null,
    mxCheckedAt: null,
    mxHosts: [],
    syntaxValid: true,
    dnsCheckStatus: "not_checked",
    confidenceScore:
      validated.discoveryMethod === "public_listed"
        ? 90
        : validated.discoveryMethod === "pattern_inferred"
          ? 55
          : 40,
    verificationNotes:
      validated.discoveryMethod === "candidate_supplied"
        ? "Supplied by candidate; not independently verified."
        : validated.discoveryMethod === "pattern_inferred"
          ? "Pattern inferred from documented convention; mailbox existence unverified."
          : "Publicly listed source attached; DNS MX check can be run separately.",
    lastVerifiedAt: isPublic ? now : null,
    createdAt: now,
    updatedAt: now,
  });

  const sourceKind: SourceKind =
    validated.discoveryMethod === "candidate_supplied"
      ? "candidate_provided"
      : validated.sourceKind;

  const evidence: SourceEvidence = sourceEvidenceSchema.parse({
    id: evidenceId,
    entityType: "founder_email",
    startupId: validated.startupId,
    founderId: validated.founderId,
    founderEmailId: emailId,
    sourceKind,
    sourceUrl:
      validated.sourceUrl && validated.sourceUrl.trim() !== ""
        ? validated.sourceUrl.trim()
        : null,
    sourceTitle:
      validated.sourceTitle && validated.sourceTitle.trim() !== ""
        ? validated.sourceTitle.trim()
        : validated.discoveryMethod === "candidate_supplied"
          ? "Candidate-supplied contact provenance"
          : "Researched email evidence",
    excerpt: validated.excerpt.trim(),
    confidenceNote:
      validated.confidenceNote && validated.confidenceNote.trim() !== ""
        ? validated.confidenceNote.trim()
        : null,
    capturedAt: now,
    createdAt: now,
  });

  return { email, evidence };
}

export function applyDnsValidationToEmail(
  email: FounderEmail,
  validation: {
    syntaxValid: boolean;
    dnsCheckStatus: DnsCheckStatus;
    mxRecordsPresent: boolean | null;
    mxHosts: string[];
    checkedAt: string;
    verificationNotes: string;
    hasPublicSourceEvidence: boolean;
  }
): FounderEmail {
  const verificationStatus = resolveVerificationStatus({
    syntaxValid: validation.syntaxValid,
    discoveryMethod: email.discoveryMethod,
    hasPublicSourceEvidence: validation.hasPublicSourceEvidence,
    dnsCheckStatus: validation.dnsCheckStatus,
  });

  return founderEmailSchema.parse({
    ...email,
    syntaxValid: validation.syntaxValid,
    dnsCheckStatus: validation.dnsCheckStatus,
    mxRecordsPresent: validation.mxRecordsPresent,
    mxHosts: validation.mxHosts,
    mxCheckedAt: validation.checkedAt,
    verificationStatus,
    verificationNotes: validation.verificationNotes,
    lastVerifiedAt: validation.checkedAt,
    updatedAt: validation.checkedAt,
  });
}

export function mergeEmailResearchSnapshot(
  seed: {
    founders: Founder[];
    emails: FounderEmail[];
    evidence: SourceEvidence[];
    researchRecords: FounderEmailResearchRecord[];
  },
  overlay: EmailResearchOverlayState | null,
  mode: "local_research" | "supabase"
): EmailResearchSnapshot {
  const emailMap = new Map<string, FounderEmail>();
  for (const em of seed.emails) {
    emailMap.set(em.id, em);
  }
  if (overlay) {
    for (const em of overlay.addedEmails) {
      emailMap.set(em.id, em);
    }
    for (const [id, updated] of Object.entries(overlay.updatedEmailsById)) {
      emailMap.set(id, updated);
    }
  }

  const evidenceList = [
    ...seed.evidence,
    ...(overlay?.addedEvidence ?? []),
  ];

  const researchByFounderId: Record<string, FounderEmailResearchRecord> = {};
  for (const founder of seed.founders) {
    researchByFounderId[founder.id] = {
      founderId: founder.id,
      researchStatus: "not_researched",
      researchNotes: null,
      attemptedSources: [],
      lastResearchedAt: null,
    };
  }
  for (const rec of seed.researchRecords) {
    researchByFounderId[rec.founderId] = rec;
  }
  if (overlay) {
    for (const [founderId, rec] of Object.entries(
      overlay.researchByFounderId
    )) {
      researchByFounderId[founderId] = rec;
    }
  }

  return {
    emails: Array.from(emailMap.values()),
    evidence: evidenceList,
    researchByFounderId,
    mode,
  };
}

export function summarizeEmailResearchDataset(
  founders: readonly Founder[],
  emails: readonly FounderEmail[],
  researchByFounderId: Readonly<Record<string, FounderEmailResearchRecord>>
): EmailResearchSummary {
  let researchedFounders = 0;
  let noPublicEmailFoundCount = 0;
  let needsManualReviewCount = 0;

  for (const founder of founders) {
    const state =
      researchByFounderId[founder.id]?.researchStatus ?? "not_researched";
    if (state !== "not_researched") {
      researchedFounders += 1;
    }
    if (state === "no_public_email_found") {
      noPublicEmailFoundCount += 1;
    }
    if (state === "needs_manual_review") {
      needsManualReviewCount += 1;
    }
  }

  const mxValidDomains = new Set<string>();
  let publicEmailsFoundCount = 0;
  let patternInferredCount = 0;
  let candidateSuppliedCount = 0;
  let syntaxValidCount = 0;

  for (const em of emails) {
    if (em.discoveryMethod === "public_listed") publicEmailsFoundCount += 1;
    if (em.discoveryMethod === "pattern_inferred") patternInferredCount += 1;
    if (em.discoveryMethod === "candidate_supplied") candidateSuppliedCount += 1;
    if (em.syntaxValid) syntaxValidCount += 1;
    if (em.mxRecordsPresent === true) mxValidDomains.add(em.domain.toLowerCase());
  }

  return {
    totalFounders: founders.length,
    researchedFounders,
    notResearchedFounders: founders.length - researchedFounders,
    publicEmailsFoundCount,
    patternInferredCount,
    candidateSuppliedCount,
    totalEmailRecords: emails.length,
    syntaxValidCount,
    mxValidDomainsCount: mxValidDomains.size,
    noPublicEmailFoundCount,
    needsManualReviewCount,
  };
}

export interface EmailResearchRepository {
  readonly mode: "local_research" | "supabase";
  loadOverlay(): EmailResearchOverlayState;
  saveOverlay(next: EmailResearchOverlayState): void;
  clearOverlay(): void;
}

export class LocalDraftEmailResearchRepository
  implements EmailResearchRepository
{
  readonly mode = "local_research" as const;

  loadOverlay(): EmailResearchOverlayState {
    if (typeof window === "undefined") {
      return {
        addedEmails: [],
        updatedEmailsById: {},
        addedEvidence: [],
        researchByFounderId: {},
      };
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_EMAIL_OVERLAY_KEY);
      if (!raw) {
        return {
          addedEmails: [],
          updatedEmailsById: {},
          addedEvidence: [],
          researchByFounderId: {},
        };
      }
      const parsed = overlaySchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        return {
          addedEmails: [],
          updatedEmailsById: {},
          addedEvidence: [],
          researchByFounderId: {},
        };
      }
      return parsed.data;
    } catch {
      return {
        addedEmails: [],
        updatedEmailsById: {},
        addedEvidence: [],
        researchByFounderId: {},
      };
    }
  }

  saveOverlay(next: EmailResearchOverlayState): void {
    const validated = overlaySchema.parse(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        LOCAL_EMAIL_OVERLAY_KEY,
        JSON.stringify(validated)
      );
    }
  }

  clearOverlay(): void {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LOCAL_EMAIL_OVERLAY_KEY);
    }
  }
}

/**
 * Supabase adapter boundary prepared for future cloud persistence.
 * Never exposes service-role credentials; falls back cleanly to local overlay.
 */
export class SupabaseEmailResearchRepository
  extends LocalDraftEmailResearchRepository
  implements EmailResearchRepository
{
  override readonly mode = "supabase" as unknown as "local_research";

  canQueryPublicClient(): boolean {
    return createBrowserSupabaseClient() !== null;
  }
}

export function getEmailResearchRepository(): EmailResearchRepository {
  if (isSupabaseConfigured()) {
    return new SupabaseEmailResearchRepository();
  }
  return new LocalDraftEmailResearchRepository();
}

export function createUpdatedResearchRecord(input: {
  existing: FounderEmailResearchRecord;
  researchStatus: FounderEmailResearchStatus;
  researchNotes: string | null;
  newAttempt?: {
    sourceLabel: string;
    sourceUrl: string | null;
    outcome: string;
  };
  now?: string;
}): FounderEmailResearchRecord {
  const now = input.now ?? new Date().toISOString();
  const attempts: EmailResearchAttempt[] = [...input.existing.attemptedSources];

  if (input.newAttempt) {
    attempts.unshift(
      emailResearchAttemptSchema.parse({
        id: makeUuid(),
        sourceLabel: input.newAttempt.sourceLabel.trim(),
        sourceUrl:
          input.newAttempt.sourceUrl &&
          input.newAttempt.sourceUrl.trim() !== ""
            ? input.newAttempt.sourceUrl.trim()
            : null,
        outcome: input.newAttempt.outcome.trim(),
        checkedAt: now,
      })
    );
  }

  return founderEmailResearchRecordSchema.parse({
    founderId: input.existing.founderId,
    researchStatus: founderEmailResearchStatusSchema.parse(
      input.researchStatus
    ),
    researchNotes:
      input.researchNotes && input.researchNotes.trim() !== ""
        ? input.researchNotes.trim()
        : null,
    attemptedSources: attempts,
    lastResearchedAt: now,
  });
}

export function buildAdditionalEmailEvidence(
  input: AddEmailSourceEvidenceInput,
  now = new Date().toISOString()
): SourceEvidence {
  const validated = addEmailSourceEvidenceInputSchema.parse(input);
  return sourceEvidenceSchema.parse({
    id: makeUuid(),
    entityType: "founder_email",
    startupId: validated.startupId,
    founderId: validated.founderId,
    founderEmailId: validated.founderEmailId,
    sourceKind: validated.sourceKind,
    sourceUrl:
      validated.sourceUrl && validated.sourceUrl.trim() !== ""
        ? validated.sourceUrl.trim()
        : null,
    sourceTitle:
      validated.sourceTitle && validated.sourceTitle.trim() !== ""
        ? validated.sourceTitle.trim()
        : "Additional email evidence",
    excerpt: validated.excerpt.trim(),
    confidenceNote:
      validated.confidenceNote && validated.confidenceNote.trim() !== ""
        ? validated.confidenceNote.trim()
        : null,
    capturedAt: now,
    createdAt: now,
  });
}

export interface FounderEmailViewRow {
  founder: Founder;
  startup: Startup;
  emails: FounderEmail[];
  evidenceByEmailId: Record<string, SourceEvidence[]>;
  research: FounderEmailResearchRecord;
}

export function deriveStatusAfterEmailAdd(
  currentStatus: FounderEmailResearchStatus,
  discoveryMethod: EmailDiscoveryMethod
): FounderEmailResearchStatus {
  if (discoveryMethod === "public_listed") return "public_email_found";
  if (
    discoveryMethod === "pattern_inferred" &&
    currentStatus !== "public_email_found"
  ) {
    return "pattern_inferred";
  }
  if (currentStatus === "not_researched") {
    return "research_in_progress";
  }
  return currentStatus;
}
