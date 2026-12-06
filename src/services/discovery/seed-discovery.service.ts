import {
  calculateStartupCompleteness,
  loadCuratedCatalog,
} from "@/lib/seed/load-seed";
import type {
  Founder,
  SourceEvidence,
  Startup,
  StartupDetail,
  StartupDiscoveryItem,
} from "@/types";
import {
  startupFilterSchema,
  type StartupDiscoveryFilters,
} from "./discovery-filters";
import type {
  StartupDiscoveryService,
  StartupFilter,
  StartupWithFounders,
} from "./startup-discovery.service";

export interface StartupSearchResult {
  items: StartupDiscoveryItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  filters: StartupDiscoveryFilters;
}

export interface CatalogSummaryStats {
  startupCount: number;
  founderCount: number;
  evidenceCount: number;
  corroboratedStartupCount: number;
  primarySourcedStartupCount: number;
}

export class SeedStartupDiscoveryService implements StartupDiscoveryService {
  async listStartups(filter?: StartupFilter): Promise<StartupWithFounders[]> {
    const { startups, founders } = loadCuratedCatalog();

    return startups
      .filter((startup) => {
        if (filter?.industry && filter.industry !== "all") {
          if (startup.industry.toLowerCase() !== filter.industry.toLowerCase()) {
            return false;
          }
        }
        if (filter?.stage && startup.stage !== filter.stage) {
          return false;
        }
        if (filter?.hqCity && filter.hqCity !== "all") {
          if (
            !startup.hqCity ||
            startup.hqCity.toLowerCase() !== filter.hqCity.toLowerCase()
          ) {
            return false;
          }
        }
        if (filter?.query && filter.query.trim().length > 0) {
          const q = filter.query.trim().toLowerCase();
          const startupFounders = founders.filter(
            (f) => f.startupId === startup.id
          );
          const searchable = [
            startup.name,
            startup.shortDescription ?? "",
            startup.industry,
            startup.subSector ?? "",
            startup.domain ?? "",
            startup.hqCity ?? "",
            ...startup.techStack,
            ...startupFounders.map((f) => f.fullName),
          ]
            .join(" ")
            .toLowerCase();

          if (!searchable.includes(q)) {
            return false;
          }
        }
        return true;
      })
      .map((startup) => ({
        startup,
        founders: founders.filter((f) => f.startupId === startup.id),
      }));
  }

  async getStartupBySlug(slug: string): Promise<StartupWithFounders | null> {
    const { startups, founders } = loadCuratedCatalog();
    const startup = startups.find(
      (item) => item.slug.toLowerCase() === slug.toLowerCase()
    );
    if (!startup) return null;

    return {
      startup,
      founders: founders.filter((f) => f.startupId === startup.id),
    };
  }
}

export function searchCuratedStartups(
  rawFilters: Partial<StartupDiscoveryFilters>
): StartupSearchResult {
  const filters = startupFilterSchema.parse(rawFilters);
  const { startups, founders, evidence } = loadCuratedCatalog();

  const foundersByStartup = new Map<string, Founder[]>();
  for (const founder of founders) {
    const list = foundersByStartup.get(founder.startupId) ?? [];
    list.push(founder);
    foundersByStartup.set(founder.startupId, list);
  }

  const evidenceByStartup = new Map<string, SourceEvidence[]>();
  for (const ev of evidence) {
    if (!ev.startupId) continue;
    const list = evidenceByStartup.get(ev.startupId) ?? [];
    list.push(ev);
    evidenceByStartup.set(ev.startupId, list);
  }

  const queryNormalized = filters.query.trim().toLowerCase();

  const matchingItems: StartupDiscoveryItem[] = startups
    .filter((startup: Startup) => {
      if (
        filters.industry !== "all" &&
        startup.industry.toLowerCase() !== filters.industry.toLowerCase()
      ) {
        return false;
      }

      if (filters.stage !== "all" && startup.stage !== filters.stage) {
        return false;
      }

      if (
        filters.location !== "all" &&
        (!startup.hqCity ||
          startup.hqCity.toLowerCase() !== filters.location.toLowerCase())
      ) {
        return false;
      }

      if (queryNormalized.length > 0) {
        const startupFounders = foundersByStartup.get(startup.id) ?? [];
        const haystack = [
          startup.name,
          startup.shortDescription ?? "",
          startup.industry,
          startup.subSector ?? "",
          startup.domain ?? "",
          startup.hqCity ?? "",
          ...startup.techStack,
          ...startup.hiringFocus,
          ...startupFounders.map((f) => f.fullName),
        ]
          .join(" ")
          .toLowerCase();

        if (!haystack.includes(queryNormalized)) {
          return false;
        }
      }

      return true;
    })
    .map((startup) => {
      const startupFounders = foundersByStartup.get(startup.id) ?? [];
      const startupEvidence = evidenceByStartup.get(startup.id) ?? [];
      const uniqueSources = new Set(
        startupEvidence.map((e) => e.sourceUrl).filter(Boolean)
      );

      return {
        startup,
        founders: startupFounders,
        evidence: startupEvidence,
        sourceCount: uniqueSources.size || startupEvidence.length,
        completenessPercentage: calculateStartupCompleteness(
          startup,
          startupFounders,
          startupEvidence
        ),
      };
    });

  const totalCount = matchingItems.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / filters.pageSize));
  const safePage = Math.min(filters.page, totalPages);
  const startIndex = (safePage - 1) * filters.pageSize;
  const items = matchingItems.slice(startIndex, startIndex + filters.pageSize);

  return {
    items,
    totalCount,
    page: safePage,
    pageSize: filters.pageSize,
    totalPages,
    filters: { ...filters, page: safePage },
  };
}

export function getCuratedStartupDetail(slug: string): StartupDetail | null {
  const { startups, founders, evidence } = loadCuratedCatalog();
  const startup = startups.find(
    (item) => item.slug.toLowerCase() === slug.toLowerCase()
  );
  if (!startup) return null;

  const startupFounders = founders.filter((f) => f.startupId === startup.id);
  const startupOnlyEvidence = evidence.filter(
    (e) => e.entityType === "startup" && e.startupId === startup.id
  );

  const founderEvidenceById: Record<string, SourceEvidence[]> = {};
  for (const founder of startupFounders) {
    founderEvidenceById[founder.id] = evidence.filter(
      (e) => e.entityType === "founder" && e.founderId === founder.id
    );
  }

  return {
    startup,
    founders: startupFounders,
    evidence: startupOnlyEvidence,
    founderEvidenceById,
    completenessPercentage: calculateStartupCompleteness(
      startup,
      startupFounders,
      startupOnlyEvidence
    ),
  };
}

export function getCuratedCatalogSummary(): CatalogSummaryStats {
  const { startups, founders, evidence } = loadCuratedCatalog();

  return {
    startupCount: startups.length,
    founderCount: founders.length,
    evidenceCount: evidence.length,
    corroboratedStartupCount: startups.filter(
      (s) => s.researchStatus === "corroborated"
    ).length,
    primarySourcedStartupCount: startups.filter(
      (s) => s.researchStatus === "primary_sourced"
    ).length,
  };
}
