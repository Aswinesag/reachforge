import { loadCuratedCatalog } from "../../lib/seed/load-seed";
import type { FounderEmail, SourceEvidence } from "../../types/domain";
import { checkDomainMxWithDns } from "./email-validation.service";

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

export class CuratedSeedEmailDiscoveryService
  implements EmailDiscoveryService
{
  async listFounderEmails(founderId: string): Promise<EmailDiscoveryResult> {
    const catalog = loadCuratedCatalog();
    const founderEmails = catalog.founderEmails.filter(
      (e) => e.founderId === founderId
    );
    const emailIds = new Set(founderEmails.map((e) => e.id));

    return {
      publicEmails: founderEmails.filter((e) => e.isPublic),
      inferredEmails: founderEmails.filter((e) => !e.isPublic),
      evidence: catalog.evidence.filter(
        (ev) =>
          ev.entityType === "founder_email" &&
          ev.founderEmailId !== null &&
          emailIds.has(ev.founderEmailId)
      ),
    };
  }

  async checkDomainMx(domain: string): Promise<DomainMxCheckResult> {
    const result = await checkDomainMxWithDns(domain);
    return {
      domain: result.domain,
      mxRecordsPresent: result.mxRecordsPresent === true,
      mxHosts: result.mxHosts,
      checkedAt: result.checkedAt,
      provesMailboxExistence: false,
    };
  }
}

export * from "./email-repository";
export * from "./email-validation.service";
