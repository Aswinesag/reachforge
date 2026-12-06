import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

const startupStageSchema = z.enum([
  "pre_seed",
  "seed",
  "series_a",
  "series_b",
  "growth",
  "bootstrapped",
  "unknown",
]);

const researchStatusSchema = z.enum([
  "corroborated",
  "primary_sourced",
  "partial",
  "unverified",
]);

const startupSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  websiteUrl: z.string().url().nullable(),
  domain: z.string().nullable(),
  hqCity: z.string().nullable(),
  country: z.string(),
  industry: z.string().min(1),
  subSector: z.string().nullable(),
  stage: startupStageSchema,
  employeeBand: z.string().nullable(),
  foundedYear: z.number().int().min(1990).max(2100).nullable(),
  shortDescription: z.string().nullable(),
  techStack: z.array(z.string()),
  hiringFocus: z.array(z.string()),
  primarySourceUrl: z.string().url().nullable(),
  lastVerifiedAt: z.string().datetime().nullable(),
  researchStatus: researchStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const founderSchema = z.object({
  id: z.string().uuid(),
  startupId: z.string().uuid(),
  fullName: z.string().min(1),
  roleTitle: z.string().min(1),
  isPrimaryContact: z.boolean(),
  linkedinUrl: z.string().url().nullable(),
  githubUrl: z.string().url().nullable(),
  xHandle: z.string().nullable(),
  personalSiteUrl: z.string().url().nullable(),
  bioSummary: z.string().nullable(),
  backgroundTags: z.array(z.string()),
  educationSummary: z.string().nullable(),
  priorCompanies: z.array(z.string()),
  lastResearchedAt: z.string().datetime().nullable(),
  researchStatus: researchStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const sourceEvidenceSchema = z.object({
  id: z.string().uuid(),
  entityType: z.enum(["startup", "founder", "founder_email"]),
  startupId: z.string().uuid().nullable(),
  founderId: z.string().uuid().nullable(),
  founderEmailId: z.string().uuid().nullable(),
  sourceKind: z.enum([
    "company_website",
    "official_blog",
    "linkedin_public",
    "github_profile",
    "press_release",
    "investor_directory",
    "dns_mx_record",
    "public_directory",
    "candidate_provided",
  ]),
  sourceUrl: z.string().url().nullable(),
  sourceTitle: z.string().nullable(),
  excerpt: z.string().min(1),
  confidenceNote: z.string().nullable(),
  capturedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});

function readJson(relativePath) {
  const fullPath = resolve(process.cwd(), relativePath);
  return JSON.parse(readFileSync(fullPath, "utf8"));
}

const rawStartups = readJson("src/data/seed/startups.json");
const rawFounders = readJson("src/data/seed/founders.json");
const rawEvidence = readJson("src/data/seed/source-evidence.json");

const errors = [];

const parsedStartups = z.array(startupSchema).safeParse(rawStartups);
if (!parsedStartups.success) {
  for (const issue of parsedStartups.error.issues) {
    errors.push(`Startup [${issue.path.join(".")}]: ${issue.message}`);
  }
}

const parsedFounders = z.array(founderSchema).safeParse(rawFounders);
if (!parsedFounders.success) {
  for (const issue of parsedFounders.error.issues) {
    errors.push(`Founder [${issue.path.join(".")}]: ${issue.message}`);
  }
}

const parsedEvidence = z.array(sourceEvidenceSchema).safeParse(rawEvidence);
if (!parsedEvidence.success) {
  for (const issue of parsedEvidence.error.issues) {
    errors.push(`Evidence [${issue.path.join(".")}]: ${issue.message}`);
  }
}

const startups = parsedStartups.success ? parsedStartups.data : [];
const founders = parsedFounders.success ? parsedFounders.data : [];
const evidence = parsedEvidence.success ? parsedEvidence.data : [];

const startupIds = new Set();
const slugs = new Set();
const domains = new Set();

for (const s of startups) {
  if (startupIds.has(s.id)) errors.push(`Duplicate startup id: ${s.id}`);
  startupIds.add(s.id);
  if (slugs.has(s.slug.toLowerCase())) errors.push(`Duplicate slug: ${s.slug}`);
  slugs.add(s.slug.toLowerCase());
  if (s.domain) {
    if (domains.has(s.domain.toLowerCase())) {
      errors.push(`Duplicate domain: ${s.domain}`);
    }
    domains.add(s.domain.toLowerCase());
  }
}

const founderIds = new Set();
const founderPairs = new Set();
const foundersByStartup = new Map();

for (const f of founders) {
  if (founderIds.has(f.id)) errors.push(`Duplicate founder id: ${f.id}`);
  founderIds.add(f.id);

  if (!startupIds.has(f.startupId)) {
    errors.push(`Orphan founder ${f.fullName} -> ${f.startupId}`);
  }

  const key = `${f.startupId}::${f.fullName.toLowerCase()}`;
  if (founderPairs.has(key)) {
    errors.push(`Duplicate founder ${f.fullName} on startup ${f.startupId}`);
  }
  founderPairs.add(key);

  const list = foundersByStartup.get(f.startupId) ?? [];
  list.push(f);
  foundersByStartup.set(f.startupId, list);
}

for (const s of startups) {
  if ((foundersByStartup.get(s.id)?.length ?? 0) === 0) {
    errors.push(`Startup ${s.name} has zero founders.`);
  }
}

const startupEv = new Map();
const founderEv = new Map();

for (const ev of evidence) {
  if (ev.entityType === "founder_email") {
    errors.push(`Phase 3 seed must not contain founder_email evidence (${ev.id}).`);
  }
  if (ev.sourceUrl && ev.sourceUrl.includes("vertexaisearch.cloud.google.com")) {
    errors.push(`Redirect URL in evidence ${ev.id}`);
  }
  if (ev.entityType === "startup") {
    if (!ev.startupId || !startupIds.has(ev.startupId)) {
      errors.push(`Evidence ${ev.id} invalid startupId.`);
    } else {
      const list = startupEv.get(ev.startupId) ?? [];
      list.push(ev);
      startupEv.set(ev.startupId, list);
    }
  }
  if (ev.entityType === "founder") {
    if (!ev.founderId || !founderIds.has(ev.founderId)) {
      errors.push(`Evidence ${ev.id} invalid founderId.`);
    } else {
      const list = founderEv.get(ev.founderId) ?? [];
      list.push(ev);
      founderEv.set(ev.founderId, list);
    }
  }
}

for (const s of startups) {
  const list = startupEv.get(s.id) ?? [];
  const distinctUrls = new Set(list.map((e) => e.sourceUrl).filter(Boolean));
  if (list.length === 0) errors.push(`Startup ${s.name} missing source evidence.`);
  if (s.researchStatus === "corroborated" && distinctUrls.size < 2) {
    errors.push(
      `Startup ${s.name} marked corroborated with ${distinctUrls.size} distinct URL(s).`
    );
  }
}

for (const f of founders) {
  const list = founderEv.get(f.id) ?? [];
  const distinctUrls = new Set(list.map((e) => e.sourceUrl).filter(Boolean));
  if (list.length === 0) errors.push(`Founder ${f.fullName} missing source evidence.`);
  if (f.researchStatus === "corroborated" && distinctUrls.size < 2) {
    errors.push(
      `Founder ${f.fullName} marked corroborated with ${distinctUrls.size} distinct URL(s).`
    );
  }
}

console.log(
  JSON.stringify(
    {
      valid: errors.length === 0,
      startups: startups.length,
      founders: founders.length,
      evidenceRecords: evidence.length,
      startupEvidenceRecords: evidence.filter((e) => e.entityType === "startup").length,
      founderEvidenceRecords: evidence.filter((e) => e.entityType === "founder").length,
      errors,
    },
    null,
    2
  )
);

if (errors.length > 0) {
  process.exit(1);
}
