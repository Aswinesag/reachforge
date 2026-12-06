import type { StartupStage } from "../../types/database";
import type {
  CandidateOnboardingProfile,
  Founder,
  SourceEvidence,
  Startup,
} from "../../types/domain";
import {
  EVIDENCE_COVERAGE_THRESHOLDS,
  INDUSTRY_DOMAIN_KEYWORDS,
  LOCATION_ALIASES,
  MATCHING_MODEL_VERSION,
  MATCHING_WEIGHTS,
  SKILL_ALIAS_MAP,
  STAGE_ADJACENCY,
  TOTAL_MATCHING_WEIGHT,
  type MatchingDimensionWeights,
} from "./matching-config";
import {
  founderMatchRecommendationSchema,
  type DimensionEvaluation,
  type FounderMatchRecommendation,
  type MatchConfidenceStatus,
  type RankedFounderMatchView,
  type SourceEvidenceReference,
  type StructuredMatchReason,
} from "./matching-schemas";

export interface EvaluateFounderMatchInput {
  candidate: CandidateOnboardingProfile;
  candidateId?: string;
  startup: Startup;
  founder: Founder;
  startupEvidence: SourceEvidence[];
  founderEvidence: SourceEvidence[];
  weights?: MatchingDimensionWeights;
  computedAt?: string;
}

export interface CatalogMatchInput {
  candidate: CandidateOnboardingProfile;
  candidateId?: string;
  startups: Startup[];
  founders: Founder[];
  evidence: SourceEvidence[];
  weights?: MatchingDimensionWeights;
  computedAt?: string;
}

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "from",
  "into",
  "using",
  "platform",
  "company",
  "startup",
  "indian",
  "india",
  "based",
  "built",
  "help",
  "helping",
  "teams",
  "scale",
  "solutions",
  "software",
  "modern",
  "enterprise",
  "across",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeSkillToken(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!cleaned) return "";
  return SKILL_ALIAS_MAP[cleaned] ?? cleaned;
}

export function normalizeSkillList(skills: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const normalized = normalizeSkillToken(raw);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

/**
 * Extracts canonical skill tokens from free text using strict token boundaries
 * so e.g. "java" never matches "javascript" and "go" never matches "google".
 */
export function extractCanonicalSkillsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const found = new Set<string>();

  for (const [alias, canonical] of Object.entries(SKILL_ALIAS_MAP)) {
    // Skip ultra-short ambiguous aliases like "ai" or "go" unless cleanly bounded
    const pattern = new RegExp(
      `(?<![a-z0-9_+#.])${escapeRegex(alias)}(?![a-z0-9_+#.])`,
      "i"
    );
    if (pattern.test(lower)) {
      found.add(canonical);
    }
  }

  return Array.from(found);
}

export function normalizeLocation(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  return LOCATION_ALIASES[cleaned] ?? cleaned;
}

export function normalizeIndustry(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (cleaned.includes("fintech") || cleaned.includes("finance")) {
    return "fintech";
  }
  if (cleaned.includes("saas") || cleaned.includes("devtool")) {
    return "saas & devtools";
  }
  if (
    cleaned === "ai" ||
    cleaned === "ml" ||
    cleaned.includes("ai & machine") ||
    cleaned.includes("artificial intelligence") ||
    cleaned.includes("machine learning")
  ) {
    return "ai & machine learning";
  }
  if (cleaned.includes("health")) {
    return "healthtech";
  }
  if (cleaned.includes("climate") || cleaned.includes("clean") || cleaned.includes("ev")) {
    return "climate & cleantech";
  }
  if (cleaned.includes("logistic") || cleaned.includes("commerce")) {
    return "b2b commerce & logistics";
  }
  if (cleaned.includes("edtech") || cleaned.includes("education")) {
    return "edtech";
  }
  return cleaned;
}

function extractMeaningfulKeywords(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !STOPWORDS.has(t));
  return Array.from(new Set(tokens));
}

function containsTermWithBoundary(haystackLower: string, term: string): boolean {
  const pattern = new RegExp(
    `(?<![a-z0-9_])${escapeRegex(term.toLowerCase())}(?![a-z0-9_])`,
    "i"
  );
  return pattern.test(haystackLower);
}

export function deriveTransientCandidateId(
  candidate: CandidateOnboardingProfile,
  explicitCandidateId?: string
): string {
  if (explicitCandidateId && explicitCandidateId.trim().length > 0) {
    return explicitCandidateId.trim();
  }
  const email = candidate.email.trim().toLowerCase();
  return email ? `local:${email}` : "local:draft-candidate";
}

function formatStageName(stage: StartupStage): string {
  switch (stage) {
    case "pre_seed":
      return "Pre-Seed";
    case "seed":
      return "Seed";
    case "series_a":
      return "Series A";
    case "series_b":
      return "Series B";
    case "growth":
      return "Growth";
    case "bootstrapped":
      return "Bootstrapped";
    case "unknown":
      return "Unknown";
  }
}

function evaluateSkillsDimension(
  candidate: CandidateOnboardingProfile,
  startup: Startup,
  founder: Founder,
  founderEvidence: SourceEvidence[],
  weight: number
): DimensionEvaluation {
  const candidateSkills = normalizeSkillList(candidate.skills);

  // Only include founder technical expertise when supported by SourceEvidence
  const founderSupportedSkills =
    founderEvidence.length > 0
      ? extractCanonicalSkillsFromText(
          [...founder.backgroundTags, founder.bioSummary ?? ""].join(" ")
        )
      : [];

  const targetSkills = normalizeSkillList([
    ...startup.techStack,
    ...founderSupportedSkills,
  ]);

  if (candidateSkills.length === 0) {
    return {
      dimension: "skills",
      label: "Skills Overlap",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "candidate_missing",
      matchedSignals: [],
      missingSignals: ["Candidate skills not provided"],
      reasons: [
        "Skills overlap could not be evaluated because no candidate skills are listed yet.",
      ],
    };
  }

  if (targetSkills.length === 0) {
    return {
      dimension: "skills",
      label: "Skills Overlap",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "startup_missing",
      matchedSignals: [],
      missingSignals: [
        `${startup.name} tech stack and founder technical skills are not documented in cited sources`,
      ],
      reasons: [
        `Documented technical stack for ${startup.name} is not established in current source evidence.`,
      ],
    };
  }

  const candidateSet = new Set(candidateSkills);
  const matched = targetSkills.filter((skill) => candidateSet.has(skill));

  if (matched.length === 0) {
    return {
      dimension: "skills",
      label: "Skills Overlap",
      weight,
      earnedPoints: 0,
      normalizedScore: 0,
      isApplicable: true,
      availabilityState: "evaluated_mismatch",
      matchedSignals: [],
      missingSignals: [],
      reasons: [
        `Candidate skills do not overlap with documented ${startup.name} technologies (${targetSkills.join(", ")}).`,
      ],
    };
  }

  const denominator = Math.min(targetSkills.length, 4);
  const ratio = Math.min(1, matched.length / Math.max(1, denominator));
  const earnedPoints = Math.round(weight * ratio);
  const normalizedScore = Math.round((earnedPoints / weight) * 100);
  const isFull = matched.length >= denominator || ratio >= 1;

  return {
    dimension: "skills",
    label: "Skills Overlap",
    weight,
    earnedPoints,
    normalizedScore,
    isApplicable: true,
    availabilityState: isFull ? "evaluated_match" : "evaluated_partial",
    matchedSignals: matched,
    missingSignals: [],
    reasons: [
      `Candidate's ${matched.join(", ")} skill${matched.length === 1 ? "" : "s"} align with documented ${startup.name} technology and evidence-backed expertise.`,
    ],
  };
}

function evaluateProjectsDimension(
  candidate: CandidateOnboardingProfile,
  startup: Startup,
  weight: number
): DimensionEvaluation {
  if (candidate.projects.length === 0) {
    return {
      dimension: "projects",
      label: "Project Relevance",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "candidate_missing",
      matchedSignals: [],
      missingSignals: ["Candidate projects not provided"],
      reasons: [
        "Project relevance could not be evaluated because no candidate projects are recorded.",
      ],
    };
  }

  const startupDesc = startup.shortDescription ?? "";
  const startupTech = normalizeSkillList(startup.techStack);
  if (!startupDesc.trim() && startupTech.length === 0) {
    return {
      dimension: "projects",
      label: "Project Relevance",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "startup_missing",
      matchedSignals: [],
      missingSignals: [`${startup.name} product description and stack missing`],
      reasons: [
        `Startup domain and technology details for ${startup.name} are insufficient to evaluate project overlap.`,
      ],
    };
  }

  const normalizedIndustry = normalizeIndustry(startup.industry);
  const domainKeywords = new Set<string>([
    ...(INDUSTRY_DOMAIN_KEYWORDS[normalizedIndustry] ?? []),
    ...extractMeaningfulKeywords(
      `${startupDesc} ${startup.subSector ?? ""} ${startup.industry}`
    ),
  ]);

  const startupTechSet = new Set(startupTech);
  const matchedProjects: string[] = [];
  const matchedTechTokens = new Set<string>();
  const matchedDomainTokens = new Set<string>();

  for (const project of candidate.projects) {
    const projectTextLower = `${project.name} ${project.summary}`.toLowerCase();
    const projectTech = normalizeSkillList([
      ...project.techStack,
      ...extractCanonicalSkillsFromText(projectTextLower),
    ]);

    let projectHasSignal = false;

    for (const tech of projectTech) {
      if (startupTechSet.has(tech)) {
        matchedTechTokens.add(tech);
        projectHasSignal = true;
      }
    }

    for (const kw of domainKeywords) {
      if (containsTermWithBoundary(projectTextLower, kw)) {
        matchedDomainTokens.add(kw);
        projectHasSignal = true;
      }
    }

    if (projectHasSignal) {
      matchedProjects.push(project.name);
    }
  }

  if (matchedTechTokens.size === 0 && matchedDomainTokens.size === 0) {
    return {
      dimension: "projects",
      label: "Project Relevance",
      weight,
      earnedPoints: 0,
      normalizedScore: 0,
      isApplicable: true,
      availabilityState: "evaluated_mismatch",
      matchedSignals: [],
      missingSignals: [],
      reasons: [
        `Candidate projects do not show direct domain or stack overlap with ${startup.name} (${startup.industry}).`,
      ],
    };
  }

  // Up to half the weight from project tech overlap, half from domain keyword alignment
  const halfWeight = weight / 2;
  const techPoints =
    startupTech.length > 0
      ? Math.min(halfWeight, (matchedTechTokens.size / Math.min(startupTech.length, 3)) * halfWeight)
      : 0;
  const domainPoints = Math.min(
    startupTech.length > 0 ? halfWeight : weight,
    (matchedDomainTokens.size / 3) * (startupTech.length > 0 ? halfWeight : weight)
  );

  const earnedPoints = Math.min(
    weight,
    Math.round(techPoints + domainPoints)
  );
  const normalizedScore = Math.round((earnedPoints / weight) * 100);
  const matchedSignals = Array.from(
    new Set([
      ...matchedProjects.map((name) => `Project: ${name}`),
      ...Array.from(matchedTechTokens),
      ...Array.from(matchedDomainTokens).slice(0, 4),
    ])
  );

  return {
    dimension: "projects",
    label: "Project Relevance",
    weight,
    earnedPoints,
    normalizedScore,
    isApplicable: true,
    availabilityState:
      normalizedScore >= 65 ? "evaluated_match" : "evaluated_partial",
    matchedSignals,
    missingSignals: [],
    reasons: [
      `Candidate's project work (${matchedProjects.join(", ")}) aligns with ${startup.name}'s ${startup.industry} domain${matchedTechTokens.size > 0 ? ` and ${Array.from(matchedTechTokens).join(", ")} stack` : ""}.`,
    ],
  };
}

function normalizeRoleTokens(role: string): string[] {
  const lower = role.toLowerCase();
  const tokens: string[] = [];
  if (lower.includes("full-stack") || lower.includes("fullstack")) {
    tokens.push("full-stack", "backend", "frontend", "engineer");
  }
  if (lower.includes("backend")) tokens.push("backend", "engineer", "systems");
  if (lower.includes("frontend")) tokens.push("frontend", "engineer", "ui");
  if (lower.includes("founding")) tokens.push("founding", "full-stack", "product", "engineer");
  if (lower.includes("ml") || lower.includes("ai")) tokens.push("ai", "ml", "research", "engineer");
  if (lower.includes("product")) tokens.push("product", "engineer");
  if (lower.includes("intern")) tokens.push("intern", "engineer");
  if (tokens.length === 0) {
    tokens.push(...extractMeaningfulKeywords(lower));
  }
  return Array.from(new Set(tokens));
}

function evaluateExperienceAndRoleDimension(
  candidate: CandidateOnboardingProfile,
  startup: Startup,
  founder: Founder,
  founderEvidence: SourceEvidence[],
  weight: number
): DimensionEvaluation {
  const hasCandidateExperience =
    candidate.workExperience.length > 0 || candidate.internships.length > 0;
  const hasCandidateRoles = candidate.preferredRoles.length > 0;

  if (!hasCandidateExperience && !hasCandidateRoles) {
    return {
      dimension: "experience_role",
      label: "Experience & Role Relevance",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "candidate_missing",
      matchedSignals: [],
      missingSignals: [
        "Candidate work experience, internships, and preferred roles not provided",
      ],
      reasons: [
        "Experience and role relevance could not be evaluated because candidate experience and preferred roles are empty.",
      ],
    };
  }

  const hasFounderEvidence = founderEvidence.length > 0;
  const hasFounderSignals =
    hasFounderEvidence &&
    (Boolean(founder.bioSummary) ||
      founder.backgroundTags.length > 0 ||
      founder.priorCompanies.length > 0);

  if (startup.hiringFocus.length === 0 && !hasFounderSignals) {
    return {
      dimension: "experience_role",
      label: "Experience & Role Relevance",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "founder_missing",
      matchedSignals: [],
      missingSignals: [
        `Founder background for ${founder.fullName} is not sufficiently established in sources`,
      ],
      reasons: [
        `Founder background for ${founder.fullName} is not sufficiently established to score experience alignment.`,
      ],
    };
  }

  const halfWeight = weight / 2;
  let rolePoints = 0;
  let expPoints = 0;
  const matchedSignals: string[] = [];
  const missingSignals: string[] = [];
  const reasons: string[] = [];

  // Role alignment
  if (hasCandidateRoles && startup.hiringFocus.length > 0) {
    const candidateRoleTokens = new Set(
      candidate.preferredRoles.flatMap(normalizeRoleTokens)
    );
    const matchedRoles: string[] = [];
    for (const targetRole of startup.hiringFocus) {
      const targetTokens = normalizeRoleTokens(targetRole);
      if (targetTokens.some((t) => candidateRoleTokens.has(t))) {
        matchedRoles.push(targetRole);
      }
    }

    if (matchedRoles.length > 0) {
      const exactMatch = candidate.preferredRoles.some((r) =>
        startup.hiringFocus.some(
          (hf) => hf.toLowerCase() === r.trim().toLowerCase()
        )
      );
      rolePoints = exactMatch ? halfWeight : Math.round(halfWeight * 0.7);
      matchedSignals.push(...matchedRoles);
      reasons.push(
        `Preferred role aligns with ${startup.name}'s focus (${matchedRoles.join(", ")}).`
      );
    }
  } else if (!hasCandidateRoles) {
    missingSignals.push("Candidate preferred roles not specified");
  }

  // Experience & founder background alignment (strictly evidence-backed)
  if (hasCandidateExperience) {
    const expText = [
      ...candidate.workExperience.map((w) => `${w.role} ${w.highlights}`),
      ...candidate.internships.map((i) => `${i.role} ${i.highlights}`),
      candidate.education.fieldOfStudy,
    ]
      .join(" ")
      .toLowerCase();

    const normalizedIndustry = normalizeIndustry(startup.industry);
    const domainTerms = new Set<string>([
      ...(INDUSTRY_DOMAIN_KEYWORDS[normalizedIndustry] ?? []),
      ...(hasFounderSignals
        ? extractMeaningfulKeywords(
            `${founder.bioSummary ?? ""} ${founder.backgroundTags.join(" ")}`
          )
        : []),
    ]);

    const matchedExpTerms = Array.from(domainTerms).filter((term) =>
      containsTermWithBoundary(expText, term)
    );

    if (matchedExpTerms.length > 0) {
      expPoints = Math.min(
        halfWeight,
        Math.round((matchedExpTerms.length / 2) * halfWeight)
      );
      matchedSignals.push(...matchedExpTerms.slice(0, 4));
      reasons.push(
        `Candidate experience shows relevant ${matchedExpTerms.slice(0, 3).join(", ")} background.`
      );
    } else if (
      candidate.workExperience.length > 0 ||
      candidate.internships.length > 0
    ) {
      // Candidate has engineering/work experience even without domain-specific overlap
      const hasEngineeringExp = /engineer|developer|software|data|product|intern/i.test(
        expText
      );
      if (hasEngineeringExp) {
        expPoints = Math.round(halfWeight * 0.4);
        reasons.push(
          `Candidate holds relevant hands-on experience (${candidate.workExperience.length + candidate.internships.length} role(s)), though without direct domain keyword overlap.`
        );
      }
    }
  } else {
    missingSignals.push("Candidate work/internship experience not provided");
  }

  if (founder.researchStatus === "partial" || !hasFounderSignals) {
    missingSignals.push(
      `Founder background for ${founder.fullName} is partially documented`
    );
    reasons.push(
      `Founder background for ${founder.fullName} is not sufficiently established beyond role title (${founder.roleTitle}).`
    );
  } else if (
    founder.roleTitle.toLowerCase().includes("cto") ||
    founder.roleTitle.toLowerCase().includes("ceo")
  ) {
    reasons.push(
      `${founder.fullName} (${founder.roleTitle}) is a documented decision-maker at ${startup.name}.`
    );
  }

  const earnedPoints = Math.min(weight, rolePoints + expPoints);
  const normalizedScore = Math.round((earnedPoints / weight) * 100);

  return {
    dimension: "experience_role",
    label: "Experience & Role Relevance",
    weight,
    earnedPoints,
    normalizedScore,
    isApplicable: true,
    availabilityState:
      earnedPoints >= Math.round(weight * 0.65)
        ? "evaluated_match"
        : earnedPoints > 0
          ? "evaluated_partial"
          : "evaluated_mismatch",
    matchedSignals: Array.from(new Set(matchedSignals)),
    missingSignals,
    reasons:
      reasons.length > 0
        ? reasons
        : [
            `Limited overlap between candidate roles/experience and ${startup.name}'s hiring focus.`,
          ],
  };
}

function evaluateIndustryDimension(
  candidate: CandidateOnboardingProfile,
  startup: Startup,
  weight: number
): DimensionEvaluation {
  if (candidate.preferredIndustries.length === 0) {
    return {
      dimension: "industry",
      label: "Industry Preference",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "candidate_preference_unspecified",
      matchedSignals: [],
      missingSignals: ["Preferred industries not specified by candidate"],
      reasons: [
        "Industry preference was not specified by the candidate and is excluded from the compatibility denominator.",
      ],
    };
  }

  if (!startup.industry.trim()) {
    return {
      dimension: "industry",
      label: "Industry Preference",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "startup_missing",
      matchedSignals: [],
      missingSignals: [`${startup.name} industry classification missing`],
      reasons: [`Industry for ${startup.name} is not documented.`],
    };
  }

  const targetIndustry = normalizeIndustry(startup.industry);
  const candidateIndustries = candidate.preferredIndustries.map(normalizeIndustry);

  if (candidateIndustries.includes(targetIndustry)) {
    return {
      dimension: "industry",
      label: "Industry Preference",
      weight,
      earnedPoints: weight,
      normalizedScore: 100,
      isApplicable: true,
      availabilityState: "evaluated_match",
      matchedSignals: [startup.industry],
      missingSignals: [],
      reasons: [
        `Candidate's preferred industry matches ${startup.name}'s ${startup.industry} sector.`,
      ],
    };
  }

  const subSectorLower = (startup.subSector ?? "").toLowerCase();
  const partialMatch = candidate.preferredIndustries.find(
    (pref) =>
      subSectorLower.length > 0 &&
      subSectorLower.includes(pref.trim().toLowerCase())
  );

  if (partialMatch) {
    const earned = Math.round(weight * 0.65);
    return {
      dimension: "industry",
      label: "Industry Preference",
      weight,
      earnedPoints: earned,
      normalizedScore: Math.round((earned / weight) * 100),
      isApplicable: true,
      availabilityState: "evaluated_partial",
      matchedSignals: [startup.subSector ?? startup.industry],
      missingSignals: [],
      reasons: [
        `Candidate interest in ${partialMatch} partially aligns with ${startup.name}'s sub-sector (${startup.subSector}).`,
      ],
    };
  }

  return {
    dimension: "industry",
    label: "Industry Preference",
    weight,
    earnedPoints: 0,
    normalizedScore: 0,
    isApplicable: true,
    availabilityState: "evaluated_mismatch",
    matchedSignals: [],
    missingSignals: [],
    reasons: [
      `${startup.name} operates in ${startup.industry}, which differs from the candidate's preferred industries.`,
    ],
  };
}

function evaluateStageDimension(
  candidate: CandidateOnboardingProfile,
  startup: Startup,
  weight: number
): DimensionEvaluation {
  if (candidate.preferredStages.length === 0) {
    return {
      dimension: "stage",
      label: "Startup Stage Preference",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "candidate_preference_unspecified",
      matchedSignals: [],
      missingSignals: ["Preferred startup stages not specified by candidate"],
      reasons: [
        "Startup stage preference was not specified by the candidate.",
      ],
    };
  }

  if (startup.stage === "unknown") {
    return {
      dimension: "stage",
      label: "Startup Stage Preference",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "startup_missing",
      matchedSignals: [],
      missingSignals: [`${startup.name} funding stage is unknown`],
      reasons: [`Startup stage for ${startup.name} is not established.`],
    };
  }

  if (candidate.preferredStages.includes(startup.stage)) {
    const label = formatStageName(startup.stage);
    return {
      dimension: "stage",
      label: "Startup Stage Preference",
      weight,
      earnedPoints: weight,
      normalizedScore: 100,
      isApplicable: true,
      availabilityState: "evaluated_match",
      matchedSignals: [label],
      missingSignals: [],
      reasons: [
        `Preferred startup stage matches ${startup.name}'s documented ${label} stage.`,
      ],
    };
  }

  const adjacent = STAGE_ADJACENCY[startup.stage] ?? [];
  const hasAdjacent = candidate.preferredStages.some((s) =>
    adjacent.includes(s)
  );

  if (hasAdjacent) {
    const earned = Math.round(weight * 0.4);
    const label = formatStageName(startup.stage);
    return {
      dimension: "stage",
      label: "Startup Stage Preference",
      weight,
      earnedPoints: earned,
      normalizedScore: 40,
      isApplicable: true,
      availabilityState: "evaluated_partial",
      matchedSignals: [`Adjacent stage: ${label}`],
      missingSignals: [],
      reasons: [
        `${startup.name} is at the ${label} stage, adjacent to the candidate's preferred stages.`,
      ],
    };
  }

  return {
    dimension: "stage",
    label: "Startup Stage Preference",
    weight,
    earnedPoints: 0,
    normalizedScore: 0,
    isApplicable: true,
    availabilityState: "evaluated_mismatch",
    matchedSignals: [],
    missingSignals: [],
    reasons: [
      `${startup.name} is ${formatStageName(startup.stage)}, which does not match the candidate's preferred stages.`,
    ],
  };
}

function evaluateLocationDimension(
  candidate: CandidateOnboardingProfile,
  startup: Startup,
  weight: number
): DimensionEvaluation {
  if (candidate.preferredLocations.length === 0) {
    return {
      dimension: "location",
      label: "Location Preference",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "candidate_preference_unspecified",
      matchedSignals: [],
      missingSignals: ["Preferred locations not specified by candidate"],
      reasons: ["Preferred locations were not specified by the candidate."],
    };
  }

  if (!startup.hqCity || startup.hqCity.trim().length === 0) {
    return {
      dimension: "location",
      label: "Location Preference",
      weight,
      earnedPoints: 0,
      normalizedScore: null,
      isApplicable: false,
      availabilityState: "startup_missing",
      matchedSignals: [],
      missingSignals: [`${startup.name} headquarters city is not documented`],
      reasons: [
        `Headquarters location for ${startup.name} is not documented.`,
      ],
    };
  }

  const startupLocation = normalizeLocation(startup.hqCity);
  const candidateLocations = candidate.preferredLocations.map(normalizeLocation);

  if (candidateLocations.includes(startupLocation)) {
    return {
      dimension: "location",
      label: "Location Preference",
      weight,
      earnedPoints: weight,
      normalizedScore: 100,
      isApplicable: true,
      availabilityState: "evaluated_match",
      matchedSignals: [startup.hqCity],
      missingSignals: [],
      reasons: [
        `${startup.name}'s ${startup.hqCity} headquarters matches the candidate's location preference.`,
      ],
    };
  }

  if (
    candidateLocations.includes("remote") ||
    candidateLocations.includes("india")
  ) {
    const earned = Math.round(weight * 0.6);
    return {
      dimension: "location",
      label: "Location Preference",
      weight,
      earnedPoints: earned,
      normalizedScore: 60,
      isApplicable: true,
      availabilityState: "evaluated_partial",
      matchedSignals: [`Open to Remote/India (HQ: ${startup.hqCity})`],
      missingSignals: [],
      reasons: [
        `Candidate is open to Remote/pan-India roles; ${startup.name} is headquartered in ${startup.hqCity}.`,
      ],
    };
  }

  return {
    dimension: "location",
    label: "Location Preference",
    weight,
    earnedPoints: 0,
    normalizedScore: 0,
    isApplicable: true,
    availabilityState: "evaluated_mismatch",
    matchedSignals: [],
    missingSignals: [],
    reasons: [
      `${startup.name} is headquartered in ${startup.hqCity}, outside the candidate's preferred locations.`,
    ],
  };
}

function resolveConfidenceStatus(
  applicableWeight: number,
  evidenceCoveragePercentage: number
): MatchConfidenceStatus {
  if (applicableWeight <= 0) return "insufficient_data";
  if (evidenceCoveragePercentage >= EVIDENCE_COVERAGE_THRESHOLDS.highMinPercent) {
    return "high";
  }
  if (
    evidenceCoveragePercentage >=
    EVIDENCE_COVERAGE_THRESHOLDS.moderateMinPercent
  ) {
    return "moderate";
  }
  return "provisional";
}

function confidenceTierOrder(status: MatchConfidenceStatus): number {
  switch (status) {
    case "high":
      return 3;
    case "moderate":
      return 2;
    case "provisional":
      return 1;
    case "insufficient_data":
      return 0;
  }
}

export function evaluateFounderMatch(
  input: EvaluateFounderMatchInput
): FounderMatchRecommendation {
  const weights = input.weights ?? MATCHING_WEIGHTS;
  const totalWeight =
    weights.skillsOverlap +
    weights.projectRelevance +
    weights.experienceAndRole +
    weights.industryPreference +
    weights.startupStagePreference +
    weights.locationPreference || TOTAL_MATCHING_WEIGHT;

  const dimensions: DimensionEvaluation[] = [
    evaluateSkillsDimension(
      input.candidate,
      input.startup,
      input.founder,
      input.founderEvidence,
      weights.skillsOverlap
    ),
    evaluateProjectsDimension(
      input.candidate,
      input.startup,
      weights.projectRelevance
    ),
    evaluateExperienceAndRoleDimension(
      input.candidate,
      input.startup,
      input.founder,
      input.founderEvidence,
      weights.experienceAndRole
    ),
    evaluateIndustryDimension(
      input.candidate,
      input.startup,
      weights.industryPreference
    ),
    evaluateStageDimension(
      input.candidate,
      input.startup,
      weights.startupStagePreference
    ),
    evaluateLocationDimension(
      input.candidate,
      input.startup,
      weights.locationPreference
    ),
  ];

  const applicableDimensions = dimensions.filter((d) => d.isApplicable);
  const applicableWeight = applicableDimensions.reduce(
    (sum, d) => sum + d.weight,
    0
  );
  const earnedPoints = applicableDimensions.reduce(
    (sum, d) => sum + d.earnedPoints,
    0
  );

  const evidenceCoveragePercentage = Math.round(
    (applicableWeight / totalWeight) * 100
  );
  const overallScore =
    applicableWeight > 0
      ? Math.round((earnedPoints / applicableWeight) * 100)
      : 0;

  const confidenceStatus = resolveConfidenceStatus(
    applicableWeight,
    evidenceCoveragePercentage
  );

  const reasons: StructuredMatchReason[] = dimensions.flatMap((d) => {
    const impact: StructuredMatchReason["impact"] = !d.isApplicable
      ? "neutral_missing"
      : d.availabilityState === "evaluated_match"
        ? "positive"
        : d.availabilityState === "evaluated_partial"
          ? "partial"
          : "mismatch";

    return d.reasons.map((summary) => ({
      dimension: d.dimension,
      impact,
      summary,
    }));
  });

  if (confidenceStatus === "provisional") {
    reasons.push({
      dimension: "experience_role",
      impact: "neutral_missing",
      summary: `Provisional match: only ${evidenceCoveragePercentage}% of scoring weight had sufficient candidate and source data.`,
    });
  }

  const matchedSignals = Array.from(
    new Set(dimensions.flatMap((d) => d.matchedSignals))
  );
  const missingSignals = Array.from(
    new Set(dimensions.flatMap((d) => d.missingSignals))
  );

  const sourceEvidenceRefs: SourceEvidenceReference[] = [
    ...input.founderEvidence,
    ...input.startupEvidence,
  ]
    .filter(
      (ev): ev is SourceEvidence & { entityType: "startup" | "founder" } =>
        ev.entityType === "startup" || ev.entityType === "founder"
    )
    .map((ev) => ({
      id: ev.id,
      entityType: ev.entityType,
      sourceKind: ev.sourceKind,
      sourceTitle: ev.sourceTitle,
      sourceUrl: ev.sourceUrl,
    }));

  const byDim = new Map(dimensions.map((d) => [d.dimension, d]));

  const recommendation: FounderMatchRecommendation = {
    founderId: input.founder.id,
    startupId: input.startup.id,
    candidateId: deriveTransientCandidateId(input.candidate, input.candidateId),
    overallScore,
    evidenceCoveragePercentage,
    applicableWeight,
    totalWeight,
    componentScores: {
      skillsOverlap: byDim.get("skills")?.normalizedScore ?? null,
      projectRelevance: byDim.get("projects")?.normalizedScore ?? null,
      experienceAndRole: byDim.get("experience_role")?.normalizedScore ?? null,
      industryPreference: byDim.get("industry")?.normalizedScore ?? null,
      startupStagePreference: byDim.get("stage")?.normalizedScore ?? null,
      locationPreference: byDim.get("location")?.normalizedScore ?? null,
    },
    dimensions,
    reasons,
    matchedSignals,
    missingSignals,
    sourceEvidenceRefs,
    confidenceStatus,
    computedAt: input.computedAt ?? new Date().toISOString(),
    modelVersion: MATCHING_MODEL_VERSION,
  };

  return founderMatchRecommendationSchema.parse(recommendation);
}

/**
 * Deduplicates by founderId and startupId::founderId, keeping the strongest
 * deterministic match, and sorts stably:
 *   1. overallScore desc
 *   2. evidenceCoveragePercentage desc
 *   3. confidenceStatus tier desc
 *   4. startup.name asc -> founder.fullName asc -> founder.id asc
 */
export function rankFounderMatches(
  views: RankedFounderMatchView[]
): RankedFounderMatchView[] {
  const sorted = [...views].sort((a, b) => {
    if (b.match.overallScore !== a.match.overallScore) {
      return b.match.overallScore - a.match.overallScore;
    }
    if (
      b.match.evidenceCoveragePercentage !== a.match.evidenceCoveragePercentage
    ) {
      return (
        b.match.evidenceCoveragePercentage - a.match.evidenceCoveragePercentage
      );
    }
    const tierDiff =
      confidenceTierOrder(b.match.confidenceStatus) -
      confidenceTierOrder(a.match.confidenceStatus);
    if (tierDiff !== 0) return tierDiff;

    const startupDiff = a.startup.name.localeCompare(b.startup.name);
    if (startupDiff !== 0) return startupDiff;

    const founderDiff = a.founder.fullName.localeCompare(b.founder.fullName);
    if (founderDiff !== 0) return founderDiff;

    return a.founder.id.localeCompare(b.founder.id);
  });

  const seenFounderIds = new Set<string>();
  const seenPairs = new Set<string>();
  const deduped: RankedFounderMatchView[] = [];

  for (const item of sorted) {
    const pairKey = `${item.startup.id}::${item.founder.id}`;
    if (seenFounderIds.has(item.founder.id) || seenPairs.has(pairKey)) {
      continue;
    }
    seenFounderIds.add(item.founder.id);
    seenPairs.add(pairKey);
    deduped.push(item);
  }

  return deduped;
}

export function buildMatchRecommendationsForCandidate(
  input: CatalogMatchInput
): RankedFounderMatchView[] {
  const startupById = new Map<string, Startup>();
  for (const startup of input.startups) {
    startupById.set(startup.id, startup);
  }

  const startupEvidenceMap = new Map<string, SourceEvidence[]>();
  const founderEvidenceMap = new Map<string, SourceEvidence[]>();

  for (const ev of input.evidence) {
    if (ev.entityType === "startup" && ev.startupId) {
      const list = startupEvidenceMap.get(ev.startupId) ?? [];
      list.push(ev);
      startupEvidenceMap.set(ev.startupId, list);
    } else if (ev.entityType === "founder" && ev.founderId) {
      const list = founderEvidenceMap.get(ev.founderId) ?? [];
      list.push(ev);
      founderEvidenceMap.set(ev.founderId, list);
    }
  }

  const computedAt = input.computedAt ?? new Date().toISOString();
  const views: RankedFounderMatchView[] = [];

  for (const founder of input.founders) {
    const startup = startupById.get(founder.startupId);
    if (!startup) continue;

    const match = evaluateFounderMatch({
      candidate: input.candidate,
      candidateId: input.candidateId,
      startup,
      founder,
      startupEvidence: startupEvidenceMap.get(startup.id) ?? [],
      founderEvidence: founderEvidenceMap.get(founder.id) ?? [],
      weights: input.weights,
      computedAt,
    });

    views.push({ match, founder, startup });
  }

  return rankFounderMatches(views);
}
