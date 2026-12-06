import type {
  DnsCheckStatus,
  EmailDiscoveryMethod,
  EmailVerificationStatus,
} from "../../types/database";

export interface EmailSyntaxValidationResult {
  valid: boolean;
  normalizedEmail: string | null;
  localPart: string | null;
  domain: string | null;
  reason: string | null;
}

export interface EmailDomainValidationResult {
  valid: boolean;
  normalizedDomain: string | null;
  reason: string | null;
}

const LOCAL_PART_ALLOWED_REGEX = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAIN_TLD_REGEX = /^[a-z]{2,24}$/;

/**
 * Validates an email domain independently from the local part.
 * Checks length limits, label structure, hyphen placement, and TLD format.
 */
export function validateEmailDomain(
  rawDomain: string
): EmailDomainValidationResult {
  const domain = rawDomain.trim().toLowerCase();

  if (!domain) {
    return { valid: false, normalizedDomain: null, reason: "Domain is empty." };
  }

  if (domain.length > 253) {
    return {
      valid: false,
      normalizedDomain: null,
      reason: "Domain exceeds 253 characters.",
    };
  }

  if (/\s/.test(domain) || domain.includes("..")) {
    return {
      valid: false,
      normalizedDomain: null,
      reason: "Domain contains invalid whitespace or consecutive dots.",
    };
  }

  if (domain.startsWith("[") || domain.endsWith("]")) {
    return {
      valid: false,
      normalizedDomain: null,
      reason: "IP-literal domains are not supported.",
    };
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return {
      valid: false,
      normalizedDomain: null,
      reason: "Domain must include at least one dot and a valid top-level domain.",
    };
  }

  for (const label of labels) {
    if (!DOMAIN_LABEL_REGEX.test(label)) {
      return {
        valid: false,
        normalizedDomain: null,
        reason: `Malformed domain label "${label}".`,
      };
    }
  }

  const tld = labels[labels.length - 1] ?? "";
  if (!DOMAIN_TLD_REGEX.test(tld)) {
    return {
      valid: false,
      normalizedDomain: null,
      reason: `Invalid top-level domain ".${tld}".`,
    };
  }

  return { valid: true, normalizedDomain: domain, reason: null };
}

/**
 * Performs strict structural syntax validation across local part and domain.
 * Syntax validity never implies mailbox existence or deliverability.
 */
export function validateEmailSyntax(
  rawEmail: string
): EmailSyntaxValidationResult {
  const trimmed = rawEmail.trim();

  if (!trimmed) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart: null,
      domain: null,
      reason: "Email address is required.",
    };
  }

  if (trimmed.length > 254) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart: null,
      domain: null,
      reason: "Email address exceeds 254 characters.",
    };
  }

  if (/[\s<>()[\]\\,;:]/.test(trimmed)) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart: null,
      domain: null,
      reason: "Email contains invalid characters or whitespace.",
    };
  }

  const atParts = trimmed.split("@");
  if (atParts.length !== 2) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart: null,
      domain: null,
      reason: "Email must contain exactly one '@' separator.",
    };
  }

  const [localPart, domainPart] = atParts as [string, string];

  if (!localPart || localPart.length > 64) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart: null,
      domain: null,
      reason: "Local part must be between 1 and 64 characters.",
    };
  }

  if (
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..")
  ) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart: null,
      domain: null,
      reason: "Local part cannot start, end, or repeat dots.",
    };
  }

  if (!LOCAL_PART_ALLOWED_REGEX.test(localPart)) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart: null,
      domain: null,
      reason: "Local part contains unsupported characters.",
    };
  }

  const domainResult = validateEmailDomain(domainPart);
  if (!domainResult.valid || !domainResult.normalizedDomain) {
    return {
      valid: false,
      normalizedEmail: null,
      localPart,
      domain: domainPart.toLowerCase(),
      reason: domainResult.reason ?? "Invalid domain.",
    };
  }

  const normalizedEmail = `${localPart.toLowerCase()}@${domainResult.normalizedDomain}`;

  return {
    valid: true,
    normalizedEmail,
    localPart,
    domain: domainResult.normalizedDomain,
    reason: null,
  };
}

/**
 * Resolves the canonical Phase 1 EmailVerificationStatus without collapsing
 * discovery method, syntax validity, MX presence, and mailbox existence.
 */
export function resolveVerificationStatus(input: {
  syntaxValid: boolean;
  discoveryMethod: EmailDiscoveryMethod;
  hasPublicSourceEvidence: boolean;
  dnsCheckStatus: DnsCheckStatus;
}): EmailVerificationStatus {
  if (!input.syntaxValid) {
    return "unverified";
  }

  if (input.discoveryMethod === "public_listed" && input.hasPublicSourceEvidence) {
    return "public_source_confirmed";
  }

  switch (input.dnsCheckStatus) {
    case "mx_found":
      return "domain_mx_valid";
    case "no_mx":
      return "domain_mx_missing";
    case "dns_error":
    case "timeout":
    case "not_checked":
      return "format_valid_only";
  }
}
