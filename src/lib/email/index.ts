import { z } from "zod";
import type { EmailDiscoveryMethod, EmailVerificationStatus } from "@/types";

const emailSyntaxSchema = z.string().trim().email();

/**
 * Validates RFC-like email syntax only. Syntax validity does not imply
 * domain delivery capability or mailbox existence.
 */
export function isValidEmailSyntax(email: string): boolean {
  return emailSyntaxSchema.safeParse(email).success;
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
      return "Domain MX present (mailbox unverified)";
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
