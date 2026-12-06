import { z } from "zod";
import {
  founderSchema,
  sourceEvidenceSchema,
  startupSchema,
  type Founder,
  type SourceEvidence,
  type Startup,
} from "@/types";

export interface SeedValidationReport {
  valid: boolean;
  errors: string[];
  stats: {
    startupCount: number;
    founderCount: number;
    evidenceCount: number;
    startupEvidenceCount: number;
    founderEvidenceCount: number;
    corroboratedStartups: number;
    primarySourcedStartups: number;
    corroboratedFounders: number;
    primarySourcedFounders: number;
    partialFounders: number;
  };
}

function isHttpUrl(url: string | null): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateSeedDataset(input: {
  startups: unknown;
  founders: unknown;
  sourceEvidence: unknown;
}): SeedValidationReport {
  const errors: string[] = [];

  const parsedStartups = z.array(startupSchema).safeParse(input.startups);
  if (!parsedStartups.success) {
    for (const issue of parsedStartups.error.issues) {
      errors.push(`Startup schema [${issue.path.join(".")}]: ${issue.message}`);
    }
  }

  const parsedFounders = z.array(founderSchema).safeParse(input.founders);
  if (!parsedFounders.success) {
    for (const issue of parsedFounders.error.issues) {
      errors.push(`Founder schema [${issue.path.join(".")}]: ${issue.message}`);
    }
  }

  const parsedEvidence = z
    .array(sourceEvidenceSchema)
    .safeParse(input.sourceEvidence);
  if (!parsedEvidence.success) {
    for (const issue of parsedEvidence.error.issues) {
      errors.push(
        `SourceEvidence schema [${issue.path.join(".")}]: ${issue.message}`
      );
    }
  }

  const startups: Startup[] = parsedStartups.success ? parsedStartups.data : [];
  const founders: Founder[] = parsedFounders.success ? parsedFounders.data : [];
  const evidence: SourceEvidence[] = parsedEvidence.success
    ? parsedEvidence.data
    : [];

  // Duplicate checks: Startups
  const startupIds = new Set<string>();
  const startupSlugs = new Set<string>();
  const startupDomains = new Set<string>();
  const startupNames = new Set<string>();

  for (const s of startups) {
    if (startupIds.has(s.id)) errors.push(`Duplicate startup id: ${s.id}`);
    startupIds.add(s.id);

    const slugKey = s.slug.toLowerCase();
    if (startupSlugs.has(slugKey))
      errors.push(`Duplicate startup slug: ${s.slug}`);
    startupSlugs.add(slugKey);

    const nameKey = s.name.toLowerCase();
    if (startupNames.has(nameKey))
      errors.push(`Duplicate startup name: ${s.name}`);
    startupNames.add(nameKey);

    if (s.domain) {
      const domainKey = s.domain.toLowerCase();
      if (startupDomains.has(domainKey))
        errors.push(`Duplicate startup domain: ${s.domain}`);
      startupDomains.add(domainKey);
    }

    if (!isHttpUrl(s.websiteUrl))
      errors.push(`Invalid websiteUrl for ${s.name}`);
    if (!isHttpUrl(s.primarySourceUrl))
      errors.push(`Invalid primarySourceUrl for ${s.name}`);
  }

  // Duplicate & relationship checks: Founders
  const founderIds = new Set<string>();
  const founderKeysPerStartup = new Set<string>();
  const foundersByStartup = new Map<string, Founder[]>();

  for (const f of founders) {
    if (founderIds.has(f.id)) errors.push(`Duplicate founder id: ${f.id}`);
    founderIds.add(f.id);

    if (!startupIds.has(f.startupId)) {
      errors.push(
        `Founder "${f.fullName}" references unknown startupId: ${f.startupId}`
      );
    }

    const pairKey = `${f.startupId}::${f.fullName.trim().toLowerCase()}`;
    if (founderKeysPerStartup.has(pairKey)) {
      errors.push(
        `Duplicate founder "${f.fullName}" on startup ${f.startupId}`
      );
    }
    founderKeysPerStartup.add(pairKey);

    if (!isHttpUrl(f.linkedinUrl))
      errors.push(`Invalid linkedinUrl for ${f.fullName}`);
    if (!isHttpUrl(f.githubUrl))
      errors.push(`Invalid githubUrl for ${f.fullName}`);
    if (!isHttpUrl(f.personalSiteUrl))
      errors.push(`Invalid personalSiteUrl for ${f.fullName}`);

    const list = foundersByStartup.get(f.startupId) ?? [];
    list.push(f);
    foundersByStartup.set(f.startupId, list);
  }

  for (const s of startups) {
    if ((foundersByStartup.get(s.id)?.length ?? 0) === 0) {
      errors.push(`Startup "${s.name}" has zero founder records.`);
    }
  }

  // Evidence checks
  const evidenceIds = new Set<string>();
  const startupEvidence = new Map<string, SourceEvidence[]>();
  const founderEvidence = new Map<string, SourceEvidence[]>();

  for (const ev of evidence) {
    if (evidenceIds.has(ev.id)) errors.push(`Duplicate evidence id: ${ev.id}`);
    evidenceIds.add(ev.id);

    if (ev.entityType === "founder_email") {
      errors.push(
        `Phase 3 seed must not include founder_email evidence (${ev.id}).`
      );
    }

    if (!isHttpUrl(ev.sourceUrl)) {
      errors.push(`Invalid sourceUrl on evidence ${ev.id}`);
    }
    if (ev.sourceUrl?.includes("vertexaisearch.cloud.google.com")) {
      errors.push(
        `Redirect URL used instead of canonical sourceUrl on evidence ${ev.id}`
      );
    }

    if (ev.entityType === "startup") {
      if (!ev.startupId || !startupIds.has(ev.startupId)) {
        errors.push(`Startup evidence ${ev.id} references invalid startupId.`);
      } else {
        const list = startupEvidence.get(ev.startupId) ?? [];
        list.push(ev);
        startupEvidence.set(ev.startupId, list);
      }
    }

    if (ev.entityType === "founder") {
      if (!ev.founderId || !founderIds.has(ev.founderId)) {
        errors.push(`Founder evidence ${ev.id} references invalid founderId.`);
      } else {
        const list = founderEvidence.get(ev.founderId) ?? [];
        list.push(ev);
        founderEvidence.set(ev.founderId, list);
      }
    }
  }

  // Source presence & researchStatus consistency
  for (const s of startups) {
    const evList = startupEvidence.get(s.id) ?? [];
    const distinctUrls = new Set(evList.map((e) => e.sourceUrl).filter(Boolean));
    if (evList.length === 0) {
      errors.push(`Startup "${s.name}" has no source evidence records.`);
    }
    if (s.researchStatus === "corroborated" && distinctUrls.size < 2) {
      errors.push(
        `Startup "${s.name}" is marked "corroborated" but only has ${distinctUrls.size} distinct source URL(s).`
      );
    }
    if (s.researchStatus === "primary_sourced" && evList.length < 1) {
      errors.push(
        `Startup "${s.name}" is marked "primary_sourced" without source evidence.`
      );
    }
  }

  for (const f of founders) {
    const evList = founderEvidence.get(f.id) ?? [];
    const distinctUrls = new Set(evList.map((e) => e.sourceUrl).filter(Boolean));
    if (evList.length === 0) {
      errors.push(`Founder "${f.fullName}" has no source evidence records.`);
    }
    if (f.researchStatus === "corroborated" && distinctUrls.size < 2) {
      errors.push(
        `Founder "${f.fullName}" is marked "corroborated" but only has ${distinctUrls.size} distinct source URL(s).`
      );
    }
    if (f.researchStatus === "primary_sourced" && evList.length < 1) {
      errors.push(
        `Founder "${f.fullName}" is marked "primary_sourced" without source evidence.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    stats: {
      startupCount: startups.length,
      founderCount: founders.length,
      evidenceCount: evidence.length,
      startupEvidenceCount: evidence.filter((e) => e.entityType === "startup")
        .length,
      founderEvidenceCount: evidence.filter((e) => e.entityType === "founder")
        .length,
      corroboratedStartups: startups.filter(
        (s) => s.researchStatus === "corroborated"
      ).length,
      primarySourcedStartups: startups.filter(
        (s) => s.researchStatus === "primary_sourced"
      ).length,
      corroboratedFounders: founders.filter(
        (f) => f.researchStatus === "corroborated"
      ).length,
      primarySourcedFounders: founders.filter(
        (f) => f.researchStatus === "primary_sourced"
      ).length,
      partialFounders: founders.filter((f) => f.researchStatus === "partial")
        .length,
    },
  };
}
