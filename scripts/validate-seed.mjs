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

const founderEmailSchema = z.object({
  id: z.string().uuid(),
  founderId: z.string().uuid(),
  emailAddress: z.string().email(),
  domain: z.string().min(1),
  discoveryMethod: z.enum([
    "public_listed",
    "pattern_inferred",
    "candidate_supplied",
  ]),
  isPublic: z.boolean(),
  inferencePattern: z.string().nullable(),
  verificationStatus: z.enum([
    "public_source_confirmed",
    "domain_mx_valid",
    "format_valid_only",
    "domain_mx_missing",
    "unverified",
  ]),
  mxRecordsPresent: z.boolean().nullable(),
  mxCheckedAt: z.string().datetime().nullable(),
  mxHosts: z.array(z.string()),
  syntaxValid: z.boolean(),
  dnsCheckStatus: z.enum([
    "mx_found",
    "no_mx",
    "dns_error",
    "timeout",
    "not_checked",
  ]),
  confidenceScore: z.number().int().min(0).max(100).nullable(),
  verificationNotes: z.string().nullable(),
  lastVerifiedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const founderEmailResearchSchema = z.object({
  founderId: z.string().uuid(),
  researchStatus: z.enum([
    "not_researched",
    "research_in_progress",
    "public_email_found",
    "pattern_inferred",
    "no_public_email_found",
    "needs_manual_review",
  ]),
  researchNotes: z.string().nullable(),
  attemptedSources: z.array(
    z.object({
      id: z.string().min(1),
      sourceLabel: z.string().min(1),
      sourceUrl: z.string().url().nullable(),
      outcome: z.string().min(1),
      checkedAt: z.string().datetime(),
    })
  ),
  lastResearchedAt: z.string().datetime().nullable(),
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
const rawEmails = readJson("src/data/seed/founder-emails.json");
const rawEmailResearch = readJson("src/data/seed/founder-email-research.json");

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

const parsedEmails = z.array(founderEmailSchema).safeParse(rawEmails);
if (!parsedEmails.success) {
  for (const issue of parsedEmails.error.issues) {
    errors.push(`FounderEmail [${issue.path.join(".")}]: ${issue.message}`);
  }
}

const parsedEmailResearch = z
  .array(founderEmailResearchSchema)
  .safeParse(rawEmailResearch);
if (!parsedEmailResearch.success) {
  for (const issue of parsedEmailResearch.error.issues) {
    errors.push(`FounderEmailResearch [${issue.path.join(".")}]: ${issue.message}`);
  }
}

const startups = parsedStartups.success ? parsedStartups.data : [];
const founders = parsedFounders.success ? parsedFounders.data : [];
const evidence = parsedEvidence.success ? parsedEvidence.data : [];
const emails = parsedEmails.success ? parsedEmails.data : [];
const emailResearch = parsedEmailResearch.success ? parsedEmailResearch.data : [];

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

// Validate founder emails
const emailIds = new Set();
const emailPairs = new Set();
for (const em of emails) {
  if (emailIds.has(em.id)) errors.push(`Duplicate email id: ${em.id}`);
  emailIds.add(em.id);

  if (!founderIds.has(em.founderId)) {
    errors.push(`FounderEmail ${em.emailAddress} references unknown founder ${em.founderId}`);
  }

  const pair = `${em.founderId}::${em.emailAddress.toLowerCase()}`;
  if (emailPairs.has(pair)) {
    errors.push(`Duplicate email ${em.emailAddress} on founder ${em.founderId}`);
  }
  emailPairs.add(pair);

  if (em.discoveryMethod === "public_listed" && !em.isPublic) {
    errors.push(`Publicly listed email ${em.emailAddress} must have isPublic=true`);
  }
  if (em.discoveryMethod !== "public_listed" && em.isPublic) {
    errors.push(`Non-public email ${em.emailAddress} must have isPublic=false`);
  }
  if (em.discoveryMethod === "pattern_inferred" && !em.inferencePattern) {
    errors.push(`Pattern-inferred email ${em.emailAddress} missing inferencePattern`);
  }
}

const startupEv = new Map();
const founderEv = new Map();
const emailEv = new Map();

for (const ev of evidence) {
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
  if (ev.entityType === "founder_email") {
    if (!ev.founderEmailId || !emailIds.has(ev.founderEmailId)) {
      errors.push(`Evidence ${ev.id} invalid founderEmailId.`);
    } else {
      const list = emailEv.get(ev.founderEmailId) ?? [];
      list.push(ev);
      emailEv.set(ev.founderEmailId, list);
    }
  }
}

for (const em of emails) {
  const list = emailEv.get(em.id) ?? [];
  if (em.discoveryMethod === "public_listed" && list.length === 0) {
    errors.push(`Public email ${em.emailAddress} missing founder_email SourceEvidence`);
  }
  if (em.discoveryMethod === "pattern_inferred" && list.length === 0) {
    errors.push(`Pattern-inferred email ${em.emailAddress} missing pattern SourceEvidence`);
  }
}

const researchFounderIds = new Set();
for (const rec of emailResearch) {
  if (researchFounderIds.has(rec.founderId)) {
    errors.push(`Duplicate email research record for founder ${rec.founderId}`);
  }
  researchFounderIds.add(rec.founderId);
  if (!founderIds.has(rec.founderId)) {
    errors.push(`Email research record references unknown founder ${rec.founderId}`);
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
      founderEmails: emails.length,
      emailResearchRecords: emailResearch.length,
      evidenceRecords: evidence.length,
      startupEvidenceRecords: evidence.filter((e) => e.entityType === "startup").length,
      founderEvidenceRecords: evidence.filter((e) => e.entityType === "founder").length,
      founderEmailEvidenceRecords: evidence.filter(
        (e) => e.entityType === "founder_email"
      ).length,
      errors,
    },
    null,
    2
  )
);

if (errors.length > 0) {
  process.exit(1);
}
