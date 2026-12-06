import type {
  Candidate,
  CandidateOnboardingProfile,
  DraftEvidenceReference,
  Founder,
  FounderEmail,
  SourceEvidence,
  Startup,
} from "../../types/domain";
import type { FounderMatchRecommendation } from "../matching/matching-schemas";

export interface EmailGenerationContextInput {
  candidate: CandidateOnboardingProfile;
  candidateId?: string;
  startup: Startup;
  founder: Founder;
  founderEmail?: FounderEmail | null;
  match?: FounderMatchRecommendation | null;
  startupEvidence: SourceEvidence[];
  founderEvidence: SourceEvidence[];
  emailEvidence?: SourceEvidence[];
}

export interface EmailGenerationContext {
  candidate: {
    id: string;
    name: string;
    educationSummary: string | null;
    skills: string[];
    workExperience: Array<{
      role: string;
      organization: string;
      period: string | null;
      highlights: string | null;
    }>;
    internships: Array<{
      role: string;
      organization: string;
      period: string | null;
      highlights: string | null;
    }>;
    projects: Array<{
      name: string;
      summary: string | null;
      techStack: string[];
    }>;
    achievements: string[];
    preferredRoles: string[];
    cvHighlights: string | null;
    hasSufficientBackground: boolean;
  };
  startup: {
    id: string;
    name: string;
    industry: string;
    subSector: string | null;
    shortDescription: string | null;
    documentedProducts: string[];
    techStack: string[];
    techStackDocumented: boolean;
    stage: string;
    hqCity: string | null;
    country: string;
    websiteUrl: string | null;
  };
  founder: {
    id: string;
    fullName: string;
    roleTitle: string;
    personalizationScope: "founder_and_startup" | "startup_fallback";
    verifiedBioSummary: string | null;
    backgroundTags: string[];
    educationSummary: string | null;
    priorCompanies: string[];
    publicLinks: string[];
    evidenceCount: number;
  };
  founderEmail: {
    id: string;
    discoveryMethod: FounderEmail["discoveryMethod"];
    verificationStatus: FounderEmail["verificationStatus"];
  } | null;
  matching: {
    overallScore: number;
    evidenceCoveragePercentage: number;
    confidenceStatus: FounderMatchRecommendation["confidenceStatus"];
    matchedSkills: string[];
    matchedDimensions: Array<{
      dimension: string;
      label: string;
      score: number | null;
      reasons: string[];
    }>;
    missingInformation: string[];
  } | null;
  availableEvidence: DraftEvidenceReference[];
}

const MAX_SHORT_TEXT = 240;
const MAX_MEDIUM_TEXT = 420;
const MAX_CV_EXCERPT = 500;

/**
 * Scrubs unnecessary personal contact details (emails, phone numbers) and
 * neutralizes delimiter/control characters so untrusted research or CV text
 * cannot act as prompt instructions.
 */
export function sanitizeUntrustedText(
  value: string | null | undefined,
  maxLength = MAX_MEDIUM_TEXT
): string {
  if (!value) return "";

  const scrubbed = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    // Strip XML-like closing/opening data tags used in prompt delimiters
    .replace(/<\/?[a-z_]+_data>/gi, "")
    .replace(/<\/?evidence_records>/gi, "")
    .replace(/```/g, "")
    // Scrub personal emails & phone numbers so unnecessary PII is not sent to LLMs
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/(?:\+?\d[\d\s()-]{7,}\d)/g, "[redacted-phone]")
    .replace(/\s+/g, " ")
    .trim();

  if (scrubbed.length <= maxLength) {
    return scrubbed;
  }
  return `${scrubbed.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}

function sanitizeArray(
  items: readonly string[] | undefined,
  maxItems: number,
  maxItemLength = 120
): string[] {
  if (!items || items.length === 0) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const cleaned = sanitizeUntrustedText(item, maxItemLength);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function candidateEntityToOnboardingProfile(
  candidate: Candidate
): CandidateOnboardingProfile {
  return {
    fullName: candidate.fullName,
    email: candidate.email,
    linkedinUrl: "",
    githubUrl: "",
    websiteUrl: "",
    education: {
      institution: "",
      degree: candidate.currentRoleOrDegree ?? "",
      fieldOfStudy: "",
      graduationYear: null,
    },
    skills: candidate.skills,
    workExperience: candidate.cvParsedData.experienceHighlights.map(
      (item, idx) => ({
        id: `exp-${idx + 1}`,
        role: candidate.headline ?? "Experience",
        organization: "Documented in CV",
        period: "",
        highlights: item,
      })
    ),
    internships: [],
    projects: candidate.cvParsedData.projectHighlights.map((item, idx) => ({
      id: `proj-${idx + 1}`,
      name: `Project ${idx + 1}`,
      summary: item,
      techStack: [],
      url: "",
    })),
    achievements: [],
    preferredRoles: candidate.preferredRoles,
    preferredIndustries: candidate.preferredIndustries,
    preferredStages: candidate.preferredStages,
    preferredLocations: candidate.location ? [candidate.location] : [],
    cv: {
      filename: candidate.cvFilename,
      fileSizeBytes: null,
      pageCount: null,
      rawText: candidate.cvRawText ?? "",
      extractedAt: candidate.cvParsedData.parsedAt ?? null,
    },
  };
}

/**
 * Builds a structured, evidence-tagged, PII-minimized context for grounded
 * cold-email generation. Never fabricates missing candidate, startup, or
 * founder attributes.
 */
export function buildEmailGenerationContext(
  input: EmailGenerationContextInput
): EmailGenerationContext {
  const {
    candidate,
    candidateId = "local-candidate",
    startup,
    founder,
    founderEmail = null,
    match = null,
    startupEvidence,
    founderEvidence,
    emailEvidence = [],
  } = input;

  const educationParts = [
    sanitizeUntrustedText(candidate.education.degree, 80),
    sanitizeUntrustedText(candidate.education.fieldOfStudy, 80),
    sanitizeUntrustedText(candidate.education.institution, 100),
    candidate.education.graduationYear
      ? `Class of ${candidate.education.graduationYear}`
      : "",
  ].filter(Boolean);

  const skills = sanitizeArray(candidate.skills, 15, 60);
  const workExperience = candidate.workExperience.slice(0, 4).map((item) => ({
    role: sanitizeUntrustedText(item.role, 80),
    organization: sanitizeUntrustedText(item.organization, 80),
    period: sanitizeUntrustedText(item.period, 50) || null,
    highlights: sanitizeUntrustedText(item.highlights, MAX_SHORT_TEXT) || null,
  }));
  const internships = candidate.internships.slice(0, 4).map((item) => ({
    role: sanitizeUntrustedText(item.role, 80),
    organization: sanitizeUntrustedText(item.organization, 80),
    period: sanitizeUntrustedText(item.period, 50) || null,
    highlights: sanitizeUntrustedText(item.highlights, MAX_SHORT_TEXT) || null,
  }));
  const projects = candidate.projects.slice(0, 4).map((item) => ({
    name: sanitizeUntrustedText(item.name, 90),
    summary: sanitizeUntrustedText(item.summary, MAX_SHORT_TEXT) || null,
    techStack: sanitizeArray(item.techStack, 10, 45),
  }));
  const achievements = sanitizeArray(candidate.achievements, 5, 160);
  const preferredRoles = sanitizeArray(candidate.preferredRoles, 6, 70);

  const cvHighlights =
    candidate.cv.rawText.trim().length > 0
      ? sanitizeUntrustedText(candidate.cv.rawText, MAX_CV_EXCERPT)
      : null;

  const hasSufficientBackground =
    skills.length > 0 ||
    projects.length > 0 ||
    workExperience.length > 0 ||
    internships.length > 0 ||
    Boolean(cvHighlights);

  const documentedProducts = sanitizeArray(
    [startup.subSector ?? "", startup.shortDescription ?? ""].filter(Boolean),
    3,
    MAX_SHORT_TEXT
  );
  const techStack = sanitizeArray(startup.techStack, 15, 60);

  // Only expose founder background claims when supported by founder evidence or
  // explicitly documented public fields; otherwise fall back to startup-level personalization.
  const hasFounderEvidence = founderEvidence.length > 0;
  const verifiedBioSummary = hasFounderEvidence
    ? sanitizeUntrustedText(founder.bioSummary, MAX_MEDIUM_TEXT) || null
    : null;
  const backgroundTags = hasFounderEvidence
    ? sanitizeArray(founder.backgroundTags, 8, 60)
    : [];
  const priorCompanies = hasFounderEvidence
    ? sanitizeArray(founder.priorCompanies, 6, 80)
    : [];
  const founderEducationSummary = hasFounderEvidence
    ? sanitizeUntrustedText(founder.educationSummary, 160) || null
    : null;

  const hasReliableFounderInfo =
    hasFounderEvidence &&
    Boolean(
      verifiedBioSummary ||
        backgroundTags.length > 0 ||
        priorCompanies.length > 0 ||
        founderEducationSummary
    );

  const publicLinks = [
    founder.linkedinUrl,
    founder.githubUrl,
    founder.personalSiteUrl,
  ].filter((link): link is string => Boolean(link));

  const evidenceCombined = [
    ...founderEvidence,
    ...startupEvidence,
    ...emailEvidence,
  ];
  const seenEvidenceIds = new Set<string>();
  const availableEvidence: DraftEvidenceReference[] = [];

  for (const ev of evidenceCombined) {
    if (seenEvidenceIds.has(ev.id)) continue;
    seenEvidenceIds.add(ev.id);
    availableEvidence.push({
      evidenceId: ev.id,
      entityType: ev.entityType,
      sourceTitle: ev.sourceTitle
        ? sanitizeUntrustedText(ev.sourceTitle, 120)
        : null,
      sourceUrl: ev.sourceUrl,
      excerpt: sanitizeUntrustedText(ev.excerpt, MAX_MEDIUM_TEXT),
    });
    if (availableEvidence.length >= 10) break;
  }

  const matchingSummary = match
    ? {
        overallScore: match.overallScore,
        evidenceCoveragePercentage: match.evidenceCoveragePercentage,
        confidenceStatus: match.confidenceStatus,
        matchedSkills: sanitizeArray(match.matchedSignals, 10, 80),
        matchedDimensions: match.dimensions
          .filter(
            (dim) =>
              dim.isApplicable &&
              (dim.availabilityState === "evaluated_match" ||
                dim.availabilityState === "evaluated_partial")
          )
          .map((dim) => ({
            dimension: dim.dimension,
            label: dim.label,
            score: dim.normalizedScore,
            reasons: sanitizeArray(dim.reasons, 2, 180),
          })),
        missingInformation: sanitizeArray(match.missingSignals, 8, 120),
      }
    : null;

  return {
    candidate: {
      id: candidateId,
      name: sanitizeUntrustedText(candidate.fullName, 100) || "Candidate",
      educationSummary:
        educationParts.length > 0 ? educationParts.join(" · ") : null,
      skills,
      workExperience,
      internships,
      projects,
      achievements,
      preferredRoles,
      cvHighlights,
      hasSufficientBackground,
    },
    startup: {
      id: startup.id,
      name: sanitizeUntrustedText(startup.name, 100),
      industry: sanitizeUntrustedText(startup.industry, 100),
      subSector: sanitizeUntrustedText(startup.subSector, 100) || null,
      shortDescription:
        sanitizeUntrustedText(startup.shortDescription, MAX_MEDIUM_TEXT) ||
        null,
      documentedProducts,
      techStack,
      techStackDocumented: techStack.length > 0,
      stage: startup.stage,
      hqCity: sanitizeUntrustedText(startup.hqCity, 80) || null,
      country: sanitizeUntrustedText(startup.country, 80) || "India",
      websiteUrl: startup.websiteUrl,
    },
    founder: {
      id: founder.id,
      fullName: sanitizeUntrustedText(founder.fullName, 100),
      roleTitle: sanitizeUntrustedText(founder.roleTitle, 100),
      personalizationScope: hasReliableFounderInfo
        ? "founder_and_startup"
        : "startup_fallback",
      verifiedBioSummary,
      backgroundTags,
      educationSummary: founderEducationSummary,
      priorCompanies,
      publicLinks,
      evidenceCount: founderEvidence.length,
    },
    founderEmail: founderEmail
      ? {
          id: founderEmail.id,
          discoveryMethod: founderEmail.discoveryMethod,
          verificationStatus: founderEmail.verificationStatus,
        }
      : null,
    matching: matchingSummary,
    availableEvidence,
  };
}
