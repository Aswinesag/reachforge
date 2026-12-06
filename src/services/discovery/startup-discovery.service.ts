import type { Founder, Startup, StartupStage } from "@/types";

export interface StartupFilter {
  query?: string;
  industry?: string;
  stage?: StartupStage;
  hqCity?: string;
}

export interface StartupWithFounders {
  startup: Startup;
  founders: Founder[];
}

export interface StartupDiscoveryService {
  listStartups(filter?: StartupFilter): Promise<StartupWithFounders[]>;
  getStartupBySlug(slug: string): Promise<StartupWithFounders | null>;
}

export {
  getResearchStatusLabel,
  getSourceKindLabel,
  getStageLabel,
  INDIAN_HUB_LOCATION_OPTIONS,
  INDUSTRY_OPTIONS,
  ROLE_SUGGESTIONS,
  STARTUP_STAGE_OPTIONS,
  startupFilterSchema,
  type StartupDiscoveryFilters,
} from "./discovery-filters";
export {
  getCuratedCatalogSummary,
  getCuratedStartupDetail,
  searchCuratedStartups,
  SeedStartupDiscoveryService,
  type CatalogSummaryStats,
  type StartupSearchResult,
} from "./seed-discovery.service";
