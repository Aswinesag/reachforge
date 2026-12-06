import type { MxRecord } from "node:dns";
import { resolveMx } from "node:dns/promises";
import {
  resolveVerificationStatus,
  validateEmailDomain,
  validateEmailSyntax,
  type EmailSyntaxValidationResult,
} from "../../lib/email/validation";
import type {
  DnsCheckStatus,
  EmailDiscoveryMethod,
  EmailVerificationStatus,
} from "../../types/database";

export type MxResolverFn = (hostname: string) => Promise<MxRecord[]>;

export interface DnsMxValidationResult {
  domain: string;
  domainValid: boolean;
  dnsCheckStatus: DnsCheckStatus;
  mxRecordsPresent: boolean | null;
  mxHosts: string[];
  checkedAt: string;
  errorCode: string | null;
  errorMessage: string | null;
  /** Always false: DNS MX validation checks domain mail routing only, never mailbox existence. */
  provesMailboxExistence: false;
}

export interface EmailFullValidationResult {
  email: string;
  syntax: EmailSyntaxValidationResult;
  dns: DnsMxValidationResult | null;
  verificationStatus: EmailVerificationStatus;
  verificationNotes: string;
  checkedAt: string;
  provesMailboxExistence: false;
}

const DEFAULT_DNS_TIMEOUT_MS = 3500;

function extractNodeErrorCode(err: unknown): string | null {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

/**
 * Server-side DNS MX record lookup using `node:dns/promises` with timeout safety
 * and injectable resolver for deterministic unit testing.
 */
export async function checkDomainMxWithDns(
  rawDomain: string,
  options?: {
    mxResolver?: MxResolverFn;
    timeoutMs?: number;
    checkedAt?: string;
  }
): Promise<DnsMxValidationResult> {
  const checkedAt = options?.checkedAt ?? new Date().toISOString();
  const domainCheck = validateEmailDomain(rawDomain);

  if (!domainCheck.valid || !domainCheck.normalizedDomain) {
    return {
      domain: rawDomain.trim().toLowerCase(),
      domainValid: false,
      dnsCheckStatus: "dns_error",
      mxRecordsPresent: null,
      mxHosts: [],
      checkedAt,
      errorCode: "INVALID_DOMAIN",
      errorMessage: domainCheck.reason ?? "Invalid domain format.",
      provesMailboxExistence: false,
    };
  }

  const domain = domainCheck.normalizedDomain;
  const resolver = options?.mxResolver ?? resolveMx;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_DNS_TIMEOUT_MS;

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      const err = new Error(`DNS MX lookup timed out after ${timeoutMs}ms`);
      (err as Error & { code?: string }).code = "DNS_TIMEOUT";
      reject(err);
    }, timeoutMs);
  });

  try {
    const records = await Promise.race([resolver(domain), timeoutPromise]);
    const sortedHosts = [...records]
      .filter((r) => typeof r.exchange === "string" && r.exchange.trim().length > 0)
      .sort((a, b) => a.priority - b.priority)
      .map((r) => r.exchange.trim().toLowerCase());

    if (sortedHosts.length === 0) {
      return {
        domain,
        domainValid: true,
        dnsCheckStatus: "no_mx",
        mxRecordsPresent: false,
        mxHosts: [],
        checkedAt,
        errorCode: null,
        errorMessage: "Domain returned zero MX records.",
        provesMailboxExistence: false,
      };
    }

    return {
      domain,
      domainValid: true,
      dnsCheckStatus: "mx_found",
      mxRecordsPresent: true,
      mxHosts: Array.from(new Set(sortedHosts)),
      checkedAt,
      errorCode: null,
      errorMessage: null,
      provesMailboxExistence: false,
    };
  } catch (err) {
    const code = extractNodeErrorCode(err);
    const message =
      err instanceof Error ? err.message : "DNS MX lookup failed.";

    if (code === "DNS_TIMEOUT" || code === "ETIMEOUT") {
      return {
        domain,
        domainValid: true,
        dnsCheckStatus: "timeout",
        mxRecordsPresent: null,
        mxHosts: [],
        checkedAt,
        errorCode: code,
        errorMessage: message,
        provesMailboxExistence: false,
      };
    }

    if (code === "ENODATA" || code === "ENOTFOUND") {
      return {
        domain,
        domainValid: true,
        dnsCheckStatus: "no_mx",
        mxRecordsPresent: false,
        mxHosts: [],
        checkedAt,
        errorCode: code,
        errorMessage: `No MX records found (${code}).`,
        provesMailboxExistence: false,
      };
    }

    return {
      domain,
      domainValid: true,
      dnsCheckStatus: "dns_error",
      mxRecordsPresent: null,
      mxHosts: [],
      checkedAt,
      errorCode: code ?? "DNS_ERROR",
      errorMessage: message,
      provesMailboxExistence: false,
    };
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
  }
}

export async function validateFounderEmailServer(input: {
  emailAddress: string;
  discoveryMethod: EmailDiscoveryMethod;
  hasPublicSourceEvidence: boolean;
  mxResolver?: MxResolverFn;
  timeoutMs?: number;
  checkedAt?: string;
}): Promise<EmailFullValidationResult> {
  const checkedAt = input.checkedAt ?? new Date().toISOString();
  const syntax = validateEmailSyntax(input.emailAddress);

  if (!syntax.valid || !syntax.domain || !syntax.normalizedEmail) {
    return {
      email: input.emailAddress.trim(),
      syntax,
      dns: null,
      verificationStatus: "unverified",
      verificationNotes: `Syntax validation failed: ${syntax.reason ?? "Invalid email format."}`,
      checkedAt,
      provesMailboxExistence: false,
    };
  }

  const dns = await checkDomainMxWithDns(syntax.domain, {
    mxResolver: input.mxResolver,
    timeoutMs: input.timeoutMs,
    checkedAt,
  });

  const verificationStatus = resolveVerificationStatus({
    syntaxValid: true,
    discoveryMethod: input.discoveryMethod,
    hasPublicSourceEvidence: input.hasPublicSourceEvidence,
    dnsCheckStatus: dns.dnsCheckStatus,
  });

  const notesParts: string[] = ["Syntax valid."];
  if (input.discoveryMethod === "public_listed") {
    notesParts.push(
      input.hasPublicSourceEvidence
        ? "Public source evidence attached."
        : "Public listing flagged, but source evidence record is missing."
    );
  } else if (input.discoveryMethod === "pattern_inferred") {
    notesParts.push("Pattern-inferred address (not publicly listed).");
  } else {
    notesParts.push("Candidate-supplied address (not independently verified).");
  }

  if (dns.dnsCheckStatus === "mx_found") {
    notesParts.push(
      `Domain MX records found (${dns.mxHosts.slice(0, 2).join(", ")}); MX confirms domain mail routing only and does not prove mailbox existence.`
    );
  } else if (dns.dnsCheckStatus === "no_mx") {
    notesParts.push("Domain returned no MX records.");
  } else if (dns.dnsCheckStatus === "timeout") {
    notesParts.push("DNS MX check timed out; retry later.");
  } else if (dns.dnsCheckStatus === "dns_error") {
    notesParts.push(`DNS MX lookup error (${dns.errorCode ?? "unknown"}).`);
  }

  return {
    email: syntax.normalizedEmail,
    syntax,
    dns,
    verificationStatus,
    verificationNotes: notesParts.join(" "),
    checkedAt,
    provesMailboxExistence: false,
  };
}
