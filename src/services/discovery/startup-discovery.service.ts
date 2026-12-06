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
