import { z } from "zod";
import startupsRaw from "@/data/seed/startups.json";
import foundersRaw from "@/data/seed/founders.json";
import sourceEvidenceRaw from "@/data/seed/source-evidence.json";
import {
  founderSchema,
  sourceEvidenceSchema,
  startupSchema,
  type Founder,
  type SourceEvidence,
  type Startup,
} from "@/types";

export interface CatalogDataset {
  startups: Startup[];
  founders: Founder[];
  evidence: SourceEvidence[];
}

let cachedDataset: CatalogDataset | null = null;

/**
 * Loads and Zod-validates the curated Indian startup, founder, and provenance seed dataset.
 * Cached per runtime so repeated discovery and detail queries stay fast and deterministic.
 */
export function loadCuratedCatalog(): CatalogDataset {
  if (cachedDataset) {
    return cachedDataset;
  }

  const startups = z.array(startupSchema).parse(startupsRaw);
  const founders = z.array(founderSchema).parse(foundersRaw);
  const evidence = z.array(sourceEvidenceSchema).parse(sourceEvidenceRaw);

  cachedDataset = { startups, founders, evidence };
  return cachedDataset;
}

/**
 * Transparent research completeness calculation based strictly on populated
 * fields and attached provenance records (never inflated).
 */
export function calculateStartupCompleteness(
  startup: Startup,
  founders: Founder[],
  evidence: SourceEvidence[]
): number {
  const checks = [
    Boolean(startup.shortDescription && startup.shortDescription.trim().length > 0),
    Boolean(startup.websiteUrl && startup.domain),
    Boolean(startup.hqCity && startup.hqCity.trim().length > 0),
    startup.stage !== "unknown",
    startup.foundedYear !== null,
    startup.techStack.length > 0 || Boolean(startup.subSector),
    founders.length > 0,
    evidence.length >= 1,
    founders.some(
      (f) => f.priorCompanies.length > 0 || f.linkedinUrl !== null
    ),
    evidence.length >= 2 || startup.researchStatus === "corroborated",
  ];

  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}
