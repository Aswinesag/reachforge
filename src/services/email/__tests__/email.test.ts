import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveVerificationStatus,
  validateEmailDomain,
  validateEmailSyntax,
} from "../../../lib/email/validation";
import type { Founder } from "../../../types/domain";
import {
  addFounderEmailInputSchema,
  applyDnsValidationToEmail,
  buildFounderEmailRecord,
  createUpdatedResearchRecord,
  hasDuplicateFounderEmail,
  mergeEmailResearchSnapshot,
  summarizeEmailResearchDataset,
} from "../email-repository";
import {
  checkDomainMxWithDns,
  validateFounderEmailServer,
} from "../email-validation.service";

const NOW = "2026-12-06T11:30:00.000Z";
const STARTUP_ID = "10000000-0000-4000-8000-000000000012";
const FOUNDER_ID = "20000000-0000-4000-8000-000000000026";

function makeFounder(id = FOUNDER_ID): Founder {
  return {
    id,
    startupId: STARTUP_ID,
    fullName: "Nithin Kamath",
    roleTitle: "Founder & CEO",
    isPrimaryContact: true,
    linkedinUrl: null,
    githubUrl: null,
    xHandle: null,
    personalSiteUrl: null,
    bioSummary: null,
    backgroundTags: [],
    educationSummary: null,
    priorCompanies: [],
    lastResearchedAt: NOW,
    researchStatus: "corroborated",
    createdAt: NOW,
    updatedAt: NOW,
  };
}

describe("ReachForge Founder Email Discovery & Validation", () => {
  it("validates well-formed email syntax and normalizes case", () => {
    const res = validateEmailSyntax("  Nithin.K@Zerodha.COM  ");
    assert.equal(res.valid, true);
    assert.equal(res.normalizedEmail, "nithin.k@zerodha.com");
    assert.equal(res.domain, "zerodha.com");
    assert.equal(res.localPart, "Nithin.K");
  });

  it("rejects invalid email syntax (missing @, spaces, leading dot, consecutive dots)", () => {
    assert.equal(validateEmailSyntax("not-an-email").valid, false);
    assert.equal(validateEmailSyntax("user name@company.com").valid, false);
    assert.equal(validateEmailSyntax(".leading@company.com").valid, false);
    assert.equal(validateEmailSyntax("two..dots@company.com").valid, false);
    assert.equal(validateEmailSyntax("a@b@company.com").valid, false);
  });

  it("validates domains independently and rejects malformed domains", () => {
    assert.equal(validateEmailDomain("niramai.com").valid, true);
    assert.equal(validateEmailDomain("localhost").valid, false);
    assert.equal(validateEmailDomain("-bad.com").valid, false);
    assert.equal(validateEmailDomain("bad..domain.com").valid, false);
    assert.equal(validateEmailDomain("[127.0.0.1]").valid, false);
    assert.equal(validateEmailDomain("company.123").valid, false);
  });

  it("handles mocked DNS MX records present sorted by priority and never claims mailbox proof", async () => {
    const mx = await checkDomainMxWithDns("zerodha.com", {
      checkedAt: NOW,
      mxResolver: async () => [
        { exchange: "alt2.aspmx.l.google.com", priority: 10 },
        { exchange: "aspmx.l.google.com", priority: 1 },
      ],
    });

    assert.equal(mx.dnsCheckStatus, "mx_found");
    assert.equal(mx.mxRecordsPresent, true);
    assert.deepEqual(mx.mxHosts, [
      "aspmx.l.google.com",
      "alt2.aspmx.l.google.com",
    ]);
    assert.equal(mx.provesMailboxExistence, false);
  });

  it("handles mocked absent MX records (ENODATA / empty list)", async () => {
    const emptyMx = await checkDomainMxWithDns("example.org", {
      checkedAt: NOW,
      mxResolver: async () => [],
    });
    assert.equal(emptyMx.dnsCheckStatus, "no_mx");
    assert.equal(emptyMx.mxRecordsPresent, false);

    const nodataMx = await checkDomainMxWithDns("example.org", {
      checkedAt: NOW,
      mxResolver: async () => {
        const err = new Error("queryMx ENODATA") as Error & { code: string };
        err.code = "ENODATA";
        throw err;
      },
    });
    assert.equal(nodataMx.dnsCheckStatus, "no_mx");
    assert.equal(nodataMx.mxRecordsPresent, false);
  });

  it("handles mocked DNS lookup failures safely", async () => {
    const failedMx = await checkDomainMxWithDns("example.org", {
      checkedAt: NOW,
      mxResolver: async () => {
        const err = new Error("SERVFAIL") as Error & { code: string };
        err.code = "ESERVFAIL";
        throw err;
      },
    });

    assert.equal(failedMx.dnsCheckStatus, "dns_error");
    assert.equal(failedMx.mxRecordsPresent, null);
    assert.equal(failedMx.errorCode, "ESERVFAIL");
    assert.equal(failedMx.provesMailboxExistence, false);
  });

  it("handles DNS lookup timeouts without hanging", async () => {
    const timedOut = await checkDomainMxWithDns("slow-domain.in", {
      checkedAt: NOW,
      timeoutMs: 15,
      mxResolver: () =>
        new Promise((resolve) => {
          setTimeout(() => resolve([]), 200);
        }),
    });

    assert.equal(timedOut.dnsCheckStatus, "timeout");
    assert.equal(timedOut.mxRecordsPresent, null);
    assert.equal(timedOut.errorCode, "DNS_TIMEOUT");
  });

  it("creates publicly sourced email records with required evidence and isPublic=true", () => {
    const { email, evidence } = buildFounderEmailRecord(
      {
        founderId: FOUNDER_ID,
        startupId: STARTUP_ID,
        emailAddress: "nithin.k@zerodha.com",
        discoveryMethod: "public_listed",
        sourceKind: "company_website",
        sourceUrl: "https://zerodha.com",
        sourceTitle: "Zerodha Escalation Matrix",
        excerpt: "Listed as CEO escalation contact.",
      },
      [],
      NOW
    );

    assert.equal(email.isPublic, true);
    assert.equal(email.discoveryMethod, "public_listed");
    assert.equal(email.verificationStatus, "public_source_confirmed");
    assert.equal(evidence.entityType, "founder_email");
    assert.equal(evidence.founderEmailId, email.id);
    assert.equal(evidence.sourceUrl, "https://zerodha.com");
  });

  it("creates pattern-inferred records with isPublic=false and documented pattern", () => {
    const { email, evidence } = buildFounderEmailRecord(
      {
        founderId: FOUNDER_ID,
        startupId: STARTUP_ID,
        emailAddress: "nikhil@zerodha.com",
        discoveryMethod: "pattern_inferred",
        inferencePattern: "first@domain (from nithin@zerodha.com)",
        sourceKind: "public_directory",
        sourceUrl: "https://zerodha.com",
        excerpt: "Co-founder filing uses first@zerodha.com.",
      },
      [],
      NOW
    );

    assert.equal(email.isPublic, false);
    assert.equal(email.discoveryMethod, "pattern_inferred");
    assert.equal(email.verificationStatus, "format_valid_only");
    assert.equal(email.inferencePattern, "first@domain (from nithin@zerodha.com)");
    assert.equal(evidence.entityType, "founder_email");
  });

  it("creates candidate-supplied records with candidate_provided source kind and non-public status", () => {
    const { email, evidence } = buildFounderEmailRecord(
      {
        founderId: FOUNDER_ID,
        startupId: STARTUP_ID,
        emailAddress: "founder@custom.in",
        discoveryMethod: "candidate_supplied",
        sourceKind: "candidate_provided",
        excerpt: "Provided by candidate from direct webinar Q&A.",
      },
      [],
      NOW
    );

    assert.equal(email.isPublic, false);
    assert.equal(email.discoveryMethod, "candidate_supplied");
    assert.equal(email.verificationStatus, "format_valid_only");
    assert.equal(evidence.sourceKind, "candidate_provided");
  });

  it("prevents duplicate email records case-insensitively per founder", () => {
    const { email } = buildFounderEmailRecord(
      {
        founderId: FOUNDER_ID,
        startupId: STARTUP_ID,
        emailAddress: "nithin@zerodha.com",
        discoveryMethod: "public_listed",
        sourceKind: "company_website",
        sourceUrl: "https://zerodha.com",
        excerpt: "Official filing.",
      },
      [],
      NOW
    );

    assert.equal(
      hasDuplicateFounderEmail([email], FOUNDER_ID, "NITHIN@ZERODHA.COM"),
      true
    );

    assert.throws(
      () =>
        buildFounderEmailRecord(
          {
            founderId: FOUNDER_ID,
            startupId: STARTUP_ID,
            emailAddress: "NITHIN@ZERODHA.COM",
            discoveryMethod: "public_listed",
            sourceKind: "company_website",
            sourceUrl: "https://zerodha.com",
            excerpt: "Duplicate entry.",
          },
          [email],
          NOW
        ),
      /Duplicate email/
    );
  });

  it("rejects missing source URL on public_listed and missing excerpt or pattern", () => {
    const missingUrl = addFounderEmailInputSchema.safeParse({
      founderId: FOUNDER_ID,
      startupId: STARTUP_ID,
      emailAddress: "ceo@company.in",
      discoveryMethod: "public_listed",
      sourceKind: "company_website",
      sourceUrl: "",
      excerpt: "Listed on site",
    });
    assert.equal(missingUrl.success, false);

    const missingPattern = addFounderEmailInputSchema.safeParse({
      founderId: FOUNDER_ID,
      startupId: STARTUP_ID,
      emailAddress: "ceo@company.in",
      discoveryMethod: "pattern_inferred",
      inferencePattern: "",
      sourceKind: "company_website",
      excerpt: "Inferred",
    });
    assert.equal(missingPattern.success, false);

    const missingExcerpt = addFounderEmailInputSchema.safeParse({
      founderId: FOUNDER_ID,
      startupId: STARTUP_ID,
      emailAddress: "ceo@company.in",
      discoveryMethod: "candidate_supplied",
      sourceKind: "candidate_provided",
      excerpt: "",
    });
    assert.equal(missingExcerpt.success, false);
  });

  it("tracks explicit no-public-email-found research outcomes without fabricating emails", () => {
    const founder = makeFounder();
    const updated = createUpdatedResearchRecord({
      existing: {
        founderId: founder.id,
        researchStatus: "not_researched",
        researchNotes: null,
        attemptedSources: [],
        lastResearchedAt: null,
      },
      researchStatus: "no_public_email_found",
      researchNotes: "Only support@company.com published.",
      newAttempt: {
        sourceLabel: "Contact Page",
        sourceUrl: "https://zerodha.com",
        outcome: "Only support email published",
      },
      now: NOW,
    });

    const snapshot = mergeEmailResearchSnapshot(
      {
        founders: [founder],
        emails: [],
        evidence: [],
        researchRecords: [updated],
      },
      null,
      "local_research"
    );

    const summary = summarizeEmailResearchDataset(
      [founder],
      snapshot.emails,
      snapshot.researchByFounderId
    );

    assert.equal(summary.researchedFounders, 1);
    assert.equal(summary.noPublicEmailFoundCount, 1);
    assert.equal(summary.totalEmailRecords, 0);
  });

  it("preserves honest verification status semantics across syntax, MX, and public evidence", async () => {
    // Publicly listed WITH evidence stays public_source_confirmed while recording MX hosts
    const fullPublic = await validateFounderEmailServer({
      emailAddress: "geetha@niramai.com",
      discoveryMethod: "public_listed",
      hasPublicSourceEvidence: true,
      checkedAt: NOW,
      mxResolver: async () => [{ exchange: "aspmx.l.google.com", priority: 1 }],
    });
    assert.equal(fullPublic.verificationStatus, "public_source_confirmed");
    assert.equal(fullPublic.dns?.mxRecordsPresent, true);
    assert.equal(fullPublic.provesMailboxExistence, false);

    // Pattern-inferred WITH MX valid becomes domain_mx_valid (NOT public_source_confirmed!)
    const inferredMx = await validateFounderEmailServer({
      emailAddress: "nidhi@niramai.com",
      discoveryMethod: "pattern_inferred",
      hasPublicSourceEvidence: false,
      checkedAt: NOW,
      mxResolver: async () => [{ exchange: "aspmx.l.google.com", priority: 1 }],
    });
    assert.equal(inferredMx.verificationStatus, "domain_mx_valid");
    assert.equal(inferredMx.provesMailboxExistence, false);

    // Ensure resolveVerificationStatus never marks pattern_inferred as public_source_confirmed
    assert.equal(
      resolveVerificationStatus({
        syntaxValid: true,
        discoveryMethod: "pattern_inferred",
        hasPublicSourceEvidence: true,
        dnsCheckStatus: "mx_found",
      }),
      "domain_mx_valid"
    );

    const { email } = buildFounderEmailRecord(
      {
        founderId: FOUNDER_ID,
        startupId: STARTUP_ID,
        emailAddress: "nidhi@niramai.com",
        discoveryMethod: "pattern_inferred",
        inferencePattern: "first@niramai.com",
        sourceKind: "public_directory",
        excerpt: "Inferred from geetha@niramai.com.",
      },
      [],
      NOW
    );

    const applied = applyDnsValidationToEmail(email, {
      syntaxValid: true,
      dnsCheckStatus: "mx_found",
      mxRecordsPresent: true,
      mxHosts: ["aspmx.l.google.com"],
      checkedAt: NOW,
      verificationNotes: inferredMx.verificationNotes,
      hasPublicSourceEvidence: false,
    });
    assert.equal(applied.verificationStatus, "domain_mx_valid");
    assert.equal(applied.isPublic, false);
  });
});
