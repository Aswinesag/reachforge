import type { FounderWithDetails, SourceEvidence } from "@/types";

export interface FounderResearchService {
  getFounderDetails(founderId: string): Promise<FounderWithDetails | null>;
  listFounderEvidence(founderId: string): Promise<SourceEvidence[]>;
}

export {
  getCuratedFounderDetail,
  listResearchedFounders,
  SeedFounderResearchService,
  type ResearchedFounderListItem,
} from "./seed-research.service";
