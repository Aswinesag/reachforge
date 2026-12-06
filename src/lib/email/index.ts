import { z } from "zod";
import type {
  DnsCheckStatus,
  EmailDiscoveryMethod,
  EmailVerificationStatus,
  FounderEmailResearchStatus,
} from "../../types/database";
import { validateEmailSyntax } from "./validation";

const emailSyntaxSchema = z.string().trim().email();

/**
 * Validates RFC-like email syntax only. Syntax validity does not imply
 * domain delivery capability or mailbox existence.
 */
export function isValidEmailSyntax(email: string): boolean {
  return emailSyntaxSchema.safeParse(email).success && validateEmailSyntax(email).valid;
}

/**
 * Enforces the Phase 1-3 safety invariant: test emails may only be sent to
 * the candidate's own verified email address, never to real founders.
 */
export function isAllowedTestRecipient(
  recipientEmail: string,
  candidateEmail: string
): boolean {
  if (!isValidEmailSyntax(recipientEmail) || !isValidEmailSyntax(candidateEmail)) {
    return false;
  }

  return recipientEmail.trim().toLowerCase() === candidateEmail.trim().toLowerCase();
}

export function getVerificationStatusLabel(status: EmailVerificationStatus): string {
  switch (status) {
    case "public_source_confirmed":
      return "Public source confirmed";
    case "domain_mx_valid":
      return "Domain MX valid (mailbox unverified)";
    case "format_valid_only":
      return "Syntax valid only";
    case "domain_mx_missing":
      return "No domain MX records";
    case "unverified":
      return "Unverified";
  }
}

export function getDiscoveryMethodLabel(method: EmailDiscoveryMethod): string {
  switch (method) {
    case "public_listed":
      return "Publicly listed";
    case "pattern_inferred":
      return "Pattern inferred";
    case "candidate_supplied":
      return "Candidate supplied";
  }
}

export function getDnsCheckStatusLabel(status: DnsCheckStatus): string {
  switch (status) {
    case "mx_found":
      return "Domain MX valid";
    case "no_mx":
      return "No domain MX";
    case "dns_error":
      return "DNS lookup error";
    case "timeout":
      return "DNS lookup timeout";
    case "not_checked":
      return "MX not checked";
  }
}

export function getEmailResearchStatusLabel(
  status: FounderEmailResearchStatus
): string {
  switch (status) {
    case "not_researched":
      return "Not researched";
    case "research_in_progress":
      return "Research in progress";
    case "public_email_found":
      return "Public email found";
    case "pattern_inferred":
      return "Pattern inferred";
    case "no_public_email_found":
      return "No public email found";
    case "needs_manual_review":
      return "Needs manual review";
  }
}

export * from "./validation";
