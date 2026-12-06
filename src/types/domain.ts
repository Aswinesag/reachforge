import { z } from "zod";

export const startupStageSchema = z.enum([
  "pre_seed",
  "seed",
  "series_a",
  "series_b",
  "growth",
  "bootstrapped",
  "unknown",
]);

export const researchStatusSchema = z.enum([
  "corroborated",
  "primary_sourced",
  "partial",
  "unverified",
]);

export const founderEmailResearchStatusSchema = z.enum([
  "not_researched",
  "research_in_progress",
  "public_email_found",
  "pattern_inferred",
  "no_public_email_found",
  "needs_manual_review",
]);

export const dnsCheckStatusSchema = z.enum([
  "mx_found",
  "no_mx",
  "dns_error",
  "timeout",
  "not_checked",
]);

export const emailDiscoveryMethodSchema = z.enum([
  "public_listed",
  "pattern_inferred",
  "candidate_supplied",
]);

export const emailVerificationStatusSchema = z.enum([
  "public_source_confirmed",
  "domain_mx_valid",
  "format_valid_only",
  "domain_mx_missing",
  "unverified",
]);

export const sourceEntityTypeSchema = z.enum([
  "startup",
  "founder",
  "founder_email",
]);

export const sourceKindSchema = z.enum([
  "company_website",
  "official_blog",
  "linkedin_public",
  "github_profile",
  "press_release",
  "investor_directory",
  "dns_mx_record",
  "public_directory",
  "candidate_provided",
]);

export const matchStatusSchema = z.enum([
  "active",
  "shortlisted",
  "dismissed",
]);

export const draftGenerationModeSchema = z.enum([
  "deterministic_template",
  "manual_edited",
  "local_model_assisted",
]);

export const emailToneSchema = z.enum([
  "professional",
  "concise",
  "conversational",
]);

export const llmProviderIdSchema = z.enum(["ollama", "openai_compatible"]);

export const outreachDraftStatusSchema = z.enum([
  "draft",
  "ready",
  "test_sent",
  "archived",
]);

export const outreachEventTypeSchema = z.enum([
  "draft_created",
  "draft_updated",
  "draft_edited",
  "copied_to_clipboard",
  "test_send_requested",
  "test_send_accepted",
  "test_send_failed",
  "test_email_sent",
  "marked_sent_externally",
  "reply_logged",
  "follow_up_scheduled",
  "archived",
]);

export const outreachEventStatusSchema = z.enum([
  "recorded",
  "pending",
  "accepted",
  "failed",
]);

export const candidateParsedCvSchema = z.object({
  extractedSkills: z.array(z.string()).default([]),
  educationEntries: z.array(z.string()).default([]),
  experienceHighlights: z.array(z.string()).default([]),
  projectHighlights: z.array(z.string()).default([]),
  links: z.array(z.string()).default([]),
  parserEngine: z.literal("pdfjs").optional(),
  parsedAt: z.string().datetime().optional(),
});

export const candidateSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable().optional(),
  fullName: z.string().min(1),
  email: z.string().email(),
  headline: z.string().nullable(),
  location: z.string().nullable(),
  currentRoleOrDegree: z.string().nullable(),
  yearsExperience: z.number().nonnegative().nullable(),
  skills: z.array(z.string()),
  preferredRoles: z.array(z.string()),
  preferredIndustries: z.array(z.string()),
  preferredStages: z.array(startupStageSchema),
  summary: z.string().nullable(),
  cvFilename: z.string().nullable(),
  cvRawText: z.string().nullable(),
  cvParsedData: candidateParsedCvSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const startupSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  websiteUrl: z.string().url().nullable(),
  domain: z.string().nullable(),
  hqCity: z.string().nullable(),
  country: z.string().default("India"),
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
  researchStatus: researchStatusSchema.default("partial"),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const founderSchema = z.object({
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
  researchStatus: researchStatusSchema.default("partial"),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const founderEmailSchema = z.object({
  id: z.string().uuid(),
  founderId: z.string().uuid(),
  emailAddress: z.string().email(),
  domain: z.string().min(1),
  discoveryMethod: emailDiscoveryMethodSchema,
  isPublic: z.boolean(),
  inferencePattern: z.string().nullable(),
  verificationStatus: emailVerificationStatusSchema,
  mxRecordsPresent: z.boolean().nullable(),
  mxCheckedAt: z.string().datetime().nullable(),
  mxHosts: z.array(z.string()),
  syntaxValid: z.boolean().default(true),
  dnsCheckStatus: dnsCheckStatusSchema.default("not_checked"),
  confidenceScore: z.number().int().min(0).max(100).nullable(),
  verificationNotes: z.string().nullable(),
  lastVerifiedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const emailResearchAttemptSchema = z.object({
  id: z.string().min(1),
  sourceLabel: z.string().min(1),
  sourceUrl: z.string().url().nullable(),
  outcome: z.string().min(1),
  checkedAt: z.string().datetime(),
});

export const founderEmailResearchRecordSchema = z.object({
  founderId: z.string().uuid(),
  researchStatus: founderEmailResearchStatusSchema,
  researchNotes: z.string().nullable(),
  attemptedSources: z.array(emailResearchAttemptSchema).default([]),
  lastResearchedAt: z.string().datetime().nullable(),
});

export const sourceEvidenceSchema = z.object({
  id: z.string().uuid(),
  entityType: sourceEntityTypeSchema,
  startupId: z.string().uuid().nullable(),
  founderId: z.string().uuid().nullable(),
  founderEmailId: z.string().uuid().nullable(),
  sourceKind: sourceKindSchema,
  sourceUrl: z.string().url().nullable(),
  sourceTitle: z.string().nullable(),
  excerpt: z.string().min(1),
  confidenceNote: z.string().nullable(),
  capturedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});

export const relevanceReasonSchema = z.object({
  factor: z.enum(["skills", "domain", "stage", "role", "background"]),
  weight: z.number().min(0).max(1),
  score: z.number().min(0).max(100),
  summary: z.string().min(1),
});

export const founderMatchSchema = z.object({
  id: z.string().uuid(),
  candidateId: z.string().uuid(),
  founderId: z.string().uuid(),
  startupId: z.string().uuid(),
  overallScore: z.number().min(0).max(100),
  skillOverlapScore: z.number().min(0).max(100),
  domainAlignmentScore: z.number().min(0).max(100),
  stagePreferenceScore: z.number().min(0).max(100),
  roleRelevanceScore: z.number().min(0).max(100),
  matchedSkills: z.array(z.string()),
  relevanceReasons: z.array(relevanceReasonSchema),
  matchStatus: matchStatusSchema,
  computedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const personalizationSignalSchema = z.object({
  signalType: z.string().min(1),
  label: z.string().min(1),
  evidenceUrl: z.string().url().nullable(),
  evidenceId: z.string().uuid().nullable().optional(),
  sourceEntity: z
    .enum(["candidate", "startup", "founder", "match"])
    .optional(),
});

export const draftEvidenceReferenceSchema = z.object({
  evidenceId: z.string().uuid(),
  entityType: sourceEntityTypeSchema,
  sourceTitle: z.string().nullable(),
  sourceUrl: z.string().url().nullable(),
  excerpt: z.string().min(1),
});

export const outreachDraftSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable().optional(),
  candidateId: z.string().min(1),
  founderId: z.string().uuid(),
  founderEmailId: z.string().uuid().nullable(),
  matchId: z.string().uuid().nullable(),
  subject: z.string().min(1),
  body: z.string().min(1),
  generationMode: draftGenerationModeSchema,
  tone: emailToneSchema.nullable().default(null),
  personalizationSignals: z.array(personalizationSignalSchema),
  evidenceReferences: z.array(draftEvidenceReferenceSchema).default([]),
  generationProvider: llmProviderIdSchema.nullable().default(null),
  modelIdentifier: z.string().nullable().default(null),
  generatedAt: z.string().datetime().nullable().default(null),
  status: outreachDraftStatusSchema,
  lastEditedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const outreachEventSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable().optional(),
  draftId: z.string().uuid(),
  candidateId: z.string().min(1),
  founderId: z.string().uuid(),
  eventType: outreachEventTypeSchema,
  status: outreachEventStatusSchema.default("recorded"),
  recipientEmail: z.string().email().nullable(),
  isTestSend: z.boolean(),
  provider: z.string().nullable().default(null),
  smtpMessageId: z.string().nullable().default(null),
  errorCode: z.string().nullable().default(null),
  errorMessage: z.string().nullable().default(null),
  metadata: z
    .record(
      z.string(),
      z.union([z.string(), z.number(), z.boolean(), z.null()])
    )
    .default({}),
  notes: z.string().nullable(),
  occurredAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});

export type CandidateParsedCv = z.infer<typeof candidateParsedCvSchema>;
export type EmailResearchAttempt = z.infer<typeof emailResearchAttemptSchema>;
export type FounderEmailResearchRecord = z.infer<
  typeof founderEmailResearchRecordSchema
>;
export type Candidate = z.infer<typeof candidateSchema>;
export type Startup = z.infer<typeof startupSchema>;
export type Founder = z.infer<typeof founderSchema>;
export type FounderEmail = z.infer<typeof founderEmailSchema>;
export type SourceEvidence = z.infer<typeof sourceEvidenceSchema>;
export type RelevanceReason = z.infer<typeof relevanceReasonSchema>;
export type FounderMatch = z.infer<typeof founderMatchSchema>;
export type DraftEvidenceReference = z.infer<
  typeof draftEvidenceReferenceSchema
>;
export type PersonalizationSignal = z.infer<typeof personalizationSignalSchema>;
export type OutreachDraft = z.infer<typeof outreachDraftSchema>;
export type OutreachEvent = z.infer<typeof outreachEventSchema>;

export interface FounderWithDetails {
  founder: Founder;
  startup: Startup;
  emails: FounderEmail[];
  evidence: SourceEvidence[];
}

export interface StartupDiscoveryItem {
  startup: Startup;
  founders: Founder[];
  evidence: SourceEvidence[];
  sourceCount: number;
  completenessPercentage: number;
}

export interface StartupDetail {
  startup: Startup;
  founders: Founder[];
  evidence: SourceEvidence[];
  founderEvidenceById: Record<string, SourceEvidence[]>;
  completenessPercentage: number;
}

export interface FounderDetail {
  founder: Founder;
  startup: Startup;
  evidence: SourceEvidence[];
  startupEvidence: SourceEvidence[];
  coFounders: Founder[];
}

// ---------------------------------------------------------------------------
// Phase 2: Candidate Onboarding & Conservative CV Extraction Schemas
// ---------------------------------------------------------------------------

export const optionalHttpUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (value === "") return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Enter a valid http:// or https:// URL" }
  );

export const candidateEducationSchema = z.object({
  institution: z.string().trim().max(160, "Institution name is too long"),
  degree: z.string().trim().max(120, "Degree is too long"),
  fieldOfStudy: z.string().trim().max(120, "Field of study is too long"),
  graduationYear: z
    .number()
    .int("Graduation year must be a whole year")
    .min(1980, "Graduation year must be 1980 or later")
    .max(2040, "Graduation year must be 2040 or earlier")
    .nullable(),
});

export const candidateExperienceItemSchema = z.object({
  id: z.string().min(1),
  role: z.string().trim().min(1, "Role title is required").max(120),
  organization: z.string().trim().min(1, "Company or organization is required").max(120),
  period: z.string().trim().max(80),
  highlights: z.string().trim().max(1000),
});

export const candidateProjectItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Project name is required").max(120),
  summary: z.string().trim().max(1000),
  techStack: z.array(z.string().trim().min(1).max(60)).max(25),
  url: optionalHttpUrlSchema,
});

export const candidateCvMetaSchema = z.object({
  filename: z.string().nullable(),
  fileSizeBytes: z.number().int().nonnegative().nullable(),
  pageCount: z.number().int().positive().nullable(),
  rawText: z.string(),
  extractedAt: z.string().nullable(),
});

export const candidateOnboardingProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name is too long"),
  email: z.string().trim().email("Enter a valid email address"),
  linkedinUrl: optionalHttpUrlSchema,
  githubUrl: optionalHttpUrlSchema,
  websiteUrl: optionalHttpUrlSchema,
  education: candidateEducationSchema,
  skills: z.array(z.string().trim().min(1).max(60)).max(50),
  workExperience: z.array(candidateExperienceItemSchema).max(20),
  internships: z.array(candidateExperienceItemSchema).max(20),
  projects: z.array(candidateProjectItemSchema).max(20),
  achievements: z.array(z.string().trim().min(1).max(300)).max(30),
  preferredRoles: z.array(z.string().trim().min(1).max(80)).max(20),
  preferredIndustries: z.array(z.string().trim().min(1).max(80)).max(20),
  preferredStages: z.array(startupStageSchema).max(10),
  preferredLocations: z.array(z.string().trim().min(1).max(80)).max(20),
  cv: candidateCvMetaSchema,
});

export const extractedCvSignalsSchema = z.object({
  rawText: z.string(),
  pageCount: z.number().int().nonnegative(),
  characterCount: z.number().int().nonnegative(),
  detectedFullName: z.string().nullable().default(null),
  detectedEmail: z.string().email().nullable(),
  detectedLinkedinUrl: z.string().nullable(),
  detectedGithubUrl: z.string().nullable(),
  detectedWebsiteUrl: z.string().nullable(),
  detectedSkills: z.array(z.string()),
  detectedEducation: candidateEducationSchema.nullable().default(null),
  detectedWorkExperience: z.array(candidateExperienceItemSchema).default([]),
  detectedInternships: z.array(candidateExperienceItemSchema).default([]),
  detectedProjects: z.array(candidateProjectItemSchema).default([]),
  detectedAchievements: z.array(z.string()).default([]),
  detectedPreferredRoles: z.array(z.string()).default([]),
  detectedPreferredLocations: z.array(z.string()).default([]),
  educationLines: z.array(z.string()),
  experienceLines: z.array(z.string()),
  projectLines: z.array(z.string()),
  achievementLines: z.array(z.string()),
  extractedAt: z.string(),
});

export type CandidateEducation = z.infer<typeof candidateEducationSchema>;
export type CandidateExperienceItem = z.infer<typeof candidateExperienceItemSchema>;
export type CandidateProjectItem = z.infer<typeof candidateProjectItemSchema>;
export type CandidateCvMeta = z.infer<typeof candidateCvMetaSchema>;
export type CandidateOnboardingProfile = z.infer<
  typeof candidateOnboardingProfileSchema
>;
export type ExtractedCvSignals = z.infer<typeof extractedCvSignalsSchema>;

export function createEmptyOnboardingProfile(): CandidateOnboardingProfile {
  return {
    fullName: "",
    email: "",
    linkedinUrl: "",
    githubUrl: "",
    websiteUrl: "",
    education: {
      institution: "",
      degree: "",
      fieldOfStudy: "",
      graduationYear: null,
    },
    skills: [],
    workExperience: [],
    internships: [],
    projects: [],
    achievements: [],
    preferredRoles: [],
    preferredIndustries: [],
    preferredStages: [],
    preferredLocations: [],
    cv: {
      filename: null,
      fileSizeBytes: null,
      pageCount: null,
      rawText: "",
      extractedAt: null,
    },
  };
}
