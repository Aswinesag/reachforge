import type { FounderEmail, SourceEvidence } from "@/types";

export interface DomainMxCheckResult {
  domain: string;
  mxRecordsPresent: boolean;
  mxHosts: string[];
  checkedAt: string;
  /** Always false: DNS MX checks verify domain mail routing, never individual mailbox existence. */
  provesMailboxExistence: false;
}

export interface EmailDiscoveryResult {
  publicEmails: FounderEmail[];
  inferredEmails: FounderEmail[];
  evidence: SourceEvidence[];
}

export interface EmailDiscoveryService {
  listFounderEmails(founderId: string): Promise<EmailDiscoveryResult>;
  checkDomainMx(domain: string): Promise<DomainMxCheckResult>;
}
