import { loadCuratedCatalog } from "@/lib/seed/load-seed";
import type {
  Founder,
  FounderDetail,
  FounderWithDetails,
  ResearchStatus,
  SourceEvidence,
  Startup,
} from "@/types";
import type { FounderResearchService } from "./founder-research.service";

export interface ResearchedFounderListItem {
  founder: Founder;
  startup: Startup;
  evidenceCount: number;
}

export class SeedFounderResearchService implements FounderResearchService {
  async getFounderDetails(founderId: string): Promise<FounderWithDetails | null> {
    const { startups, founders, evidence } = loadCuratedCatalog();
    const founder = founders.find((f) => f.id === founderId);
    if (!founder) return null;

    const startup = startups.find((s) => s.id === founder.startupId);
    if (!startup) return null;

    const founderEvidence = evidence.filter(
      (e) => e.entityType === "founder" && e.founderId === founder.id
    );

    return {
      founder,
      startup,
      emails: [], // Phase 3 scope: no founder email records
      evidence: founderEvidence,
    };
  }

  async listFounderEvidence(founderId: string): Promise<SourceEvidence[]> {
    const { evidence } = loadCuratedCatalog();
    return evidence.filter(
      (e) => e.entityType === "founder" && e.founderId === founderId
    );
  }
}

export function listResearchedFounders(options?: {
  query?: string;
  researchStatus?: ResearchStatus | "all";
}): ResearchedFounderListItem[] {
  const { startups, founders, evidence } = loadCuratedCatalog();
  const startupMap = new Map(startups.map((s) => [s.id, s]));
  const queryNorm = options?.query?.trim().toLowerCase() ?? "";
  const statusFilter = options?.researchStatus ?? "all";

  const results: ResearchedFounderListItem[] = [];

  for (const founder of founders) {
    const startup = startupMap.get(founder.startupId);
    if (!startup) continue;

    if (statusFilter !== "all" && founder.researchStatus !== statusFilter) {
      continue;
    }

    if (queryNorm.length > 0) {
      const haystack = [
        founder.fullName,
        founder.roleTitle,
        founder.bioSummary ?? "",
        startup.name,
        startup.industry,
        ...founder.priorCompanies,
        ...founder.backgroundTags,
      ]
        .join(" ")
        .toLowerCase();

      if (!haystack.includes(queryNorm)) {
        continue;
      }
    }

    const evidenceCount = evidence.filter(
      (e) => e.entityType === "founder" && e.founderId === founder.id
    ).length;

    results.push({ founder, startup, evidenceCount });
  }

  return results;
}

export function getCuratedFounderDetail(founderId: string): FounderDetail | null {
  const { startups, founders, evidence } = loadCuratedCatalog();
  const founder = founders.find((f) => f.id === founderId);
  if (!founder) return null;

  const startup = startups.find((s) => s.id === founder.startupId);
  if (!startup) return null;

  const founderEvidence = evidence.filter(
    (e) => e.entityType === "founder" && e.founderId === founder.id
  );
  const startupEvidence = evidence.filter(
    (e) => e.entityType === "startup" && e.startupId === startup.id
  );
  const coFounders = founders.filter(
    (f) => f.startupId === startup.id && f.id !== founder.id
  );

  return {
    founder,
    startup,
    evidence: founderEvidence,
    startupEvidence,
    coFounders,
  };
}
