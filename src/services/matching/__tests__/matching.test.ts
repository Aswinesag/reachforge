import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createEmptyOnboardingProfile,
  type CandidateOnboardingProfile,
  type Founder,
  type SourceEvidence,
  type Startup,
} from "../../../types/domain";
import {
  buildMatchRecommendationsForCandidate,
  evaluateFounderMatch,
  extractCanonicalSkillsFromText,
  rankFounderMatches,
} from "../matching-engine";

const NOW = "2026-12-06T11:00:00.000Z";

function makeStartup(overrides: Partial<Startup> = {}): Startup {
  return {
    id: "10000000-0000-4000-8000-000000000101",
    name: "TestForge AI",
    slug: "testforge-ai",
    websiteUrl: "https://testforge.in",
    domain: "testforge.in",
    hqCity: "Bengaluru",
    country: "India",
    industry: "SaaS & DevTools",
    subSector: "Developer Infrastructure",
    stage: "series_a",
    employeeBand: null,
    foundedYear: 2022,
    shortDescription:
      "Developer infrastructure platform building TypeScript and PostgreSQL dashboards and workflow automation.",
    techStack: ["TypeScript", "React", "PostgreSQL"],
    hiringFocus: ["Full-Stack Engineer", "Backend Engineer"],
    primarySourceUrl: "https://testforge.in",
    lastVerifiedAt: NOW,
    researchStatus: "corroborated",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeFounder(overrides: Partial<Founder> = {}): Founder {
  return {
    id: "20000000-0000-4000-8000-000000000101",
    startupId: "10000000-0000-4000-8000-000000000101",
    fullName: "Aarav Mehta",
    roleTitle: "Co-Founder & CTO",
    isPrimaryContact: true,
    linkedinUrl: null,
    githubUrl: null,
    xHandle: null,
    personalSiteUrl: null,
    bioSummary: "Co-Founder & CTO building developer workflow tools.",
    backgroundTags: ["SaaS", "Developer Tools"],
    educationSummary: null,
    priorCompanies: ["PreviousCo"],
    lastResearchedAt: NOW,
    researchStatus: "corroborated",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeStartupEvidence(startupId: string): SourceEvidence[] {
  return [
    {
      id: "30000000-0000-4000-8000-000000000101",
      entityType: "startup",
      startupId,
      founderId: null,
      founderEmailId: null,
      sourceKind: "company_website",
      sourceUrl: "https://testforge.in",
      sourceTitle: "Official Website",
      excerpt: "Verified company website.",
      confidenceNote: null,
      capturedAt: NOW,
      createdAt: NOW,
    },
  ];
}

function makeFounderEvidence(founderId: string, startupId: string): SourceEvidence[] {
  return [
    {
      id: "30000000-0000-4000-8000-000000000102",
      entityType: "founder",
      startupId,
      founderId,
      founderEmailId: null,
      sourceKind: "company_website",
      sourceUrl: "https://testforge.in",
      sourceTitle: "Founder Attribution",
      excerpt: "Verified founder attribution.",
      confidenceNote: null,
      capturedAt: NOW,
      createdAt: NOW,
    },
  ];
}

function makeCandidate(
  overrides: Partial<CandidateOnboardingProfile> = {}
): CandidateOnboardingProfile {
  return {
    ...createEmptyOnboardingProfile(),
    fullName: "Ananya Rao",
    email: "ananya@example.com",
    skills: ["TypeScript", "React", "PostgreSQL"],
    workExperience: [
      {
        id: "w1",
        role: "Software Engineer",
        organization: "BuildLabs",
        period: "2024-2025",
        highlights: "Built SaaS developer dashboards and workflow automation APIs.",
      },
    ],
    projects: [
      {
        id: "p1",
        name: "DevFlow Dashboard",
        summary: "Internal workflow automation dashboard for developer teams.",
        techStack: ["TypeScript", "React", "PostgreSQL"],
        url: "",
      },
    ],
    preferredRoles: ["Full-Stack Engineer"],
    preferredIndustries: ["SaaS & DevTools"],
    preferredStages: ["series_a"],
    preferredLocations: ["Bengaluru"],
    ...overrides,
  };
}

describe("ReachForge Explainable Matching Engine", () => {
  it("handles exact skills overlap with aliases and avoids substring false positives", () => {
    const candidate = makeCandidate({
      skills: ["TS", "reactjs", "postgres", "Java"],
    });
    const startup = makeStartup({
      techStack: ["TypeScript", "React", "PostgreSQL"],
    });
    const founder = makeFounder();

    const result = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    assert.equal(result.componentScores.skillsOverlap, 100);
    assert.deepEqual(
      result.dimensions.find((d) => d.dimension === "skills")?.matchedSignals,
      ["typescript", "react", "postgresql"]
    );

    // Ensure "Java" does not match "JavaScript"
    const extracted = extractCanonicalSkillsFromText("Built with JavaScript");
    assert.equal(extracted.includes("java"), false);
    assert.equal(extracted.includes("javascript"), true);
  });

  it("scores partial skills overlap proportionally", () => {
    const candidate = makeCandidate({
      skills: ["TypeScript"],
    });
    const startup = makeStartup({
      techStack: ["TypeScript", "React", "PostgreSQL"],
    });
    const founder = makeFounder();

    const result = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    const skillsDim = result.dimensions.find((d) => d.dimension === "skills");
    assert.equal(skillsDim?.availabilityState, "evaluated_partial");
    assert.equal(skillsDim?.earnedPoints, 10);
    assert.equal(result.componentScores.skillsOverlap, 33);
  });

  it("scores zero skills overlap as evaluated mismatch rather than missing", () => {
    const candidate = makeCandidate({
      skills: ["Rust", "Kubernetes"],
    });
    const startup = makeStartup({
      techStack: ["TypeScript", "React", "PostgreSQL"],
    });
    const founder = makeFounder();

    const result = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    const skillsDim = result.dimensions.find((d) => d.dimension === "skills");
    assert.equal(skillsDim?.isApplicable, true);
    assert.equal(skillsDim?.availabilityState, "evaluated_mismatch");
    assert.equal(skillsDim?.earnedPoints, 0);
    assert.equal(result.componentScores.skillsOverlap, 0);
  });

  it("does not penalize missing startup technology as zero mismatch and reduces evidence coverage", () => {
    const candidate = makeCandidate();
    const startup = makeStartup({ techStack: [] });
    const founder = makeFounder({ backgroundTags: [], bioSummary: "Co-Founder" });

    const result = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    const skillsDim = result.dimensions.find((d) => d.dimension === "skills");
    assert.equal(skillsDim?.isApplicable, false);
    assert.equal(skillsDim?.availabilityState, "startup_missing");
    assert.equal(skillsDim?.normalizedScore, null);
    assert.equal(result.applicableWeight, 70);
    assert.equal(result.evidenceCoveragePercentage, 70);
    assert.equal(result.confidenceStatus, "moderate");
  });

  it("excludes unspecified candidate preferences from denominator without mismatch penalty", () => {
    const candidate = makeCandidate({
      preferredIndustries: [],
      preferredStages: [],
      preferredLocations: [],
    });
    const startup = makeStartup();
    const founder = makeFounder();

    const result = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    assert.equal(result.componentScores.industryPreference, null);
    assert.equal(result.componentScores.startupStagePreference, null);
    assert.equal(result.componentScores.locationPreference, null);
    assert.equal(result.applicableWeight, 70);
    assert.equal(result.evidenceCoveragePercentage, 70);
    assert.ok(result.overallScore >= 85);
  });

  it("evaluates project relevance from project tech and domain alignment", () => {
    const candidate = makeCandidate({
      projects: [
        {
          id: "p-voice",
          name: "Indic Voice Agent",
          summary: "Built multilingual speech and LLM voice workflow.",
          techStack: ["Python", "NLP"],
          url: "",
        },
      ],
    });
    const startup = makeStartup({
      industry: "AI & Machine Learning",
      subSector: "Voice AI",
      shortDescription: "Conversational voice AI and speech orchestration platform.",
      techStack: ["Python", "NLP"],
    });
    const founder = makeFounder();

    const result = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    const projectDim = result.dimensions.find((d) => d.dimension === "projects");
    assert.equal(projectDim?.availabilityState, "evaluated_match");
    assert.ok((result.componentScores.projectRelevance ?? 0) >= 80);
  });

  it("matches industry preferences including common sector aliases", () => {
    const candidate = makeCandidate({
      preferredIndustries: ["SaaS"],
    });
    const startup = makeStartup({ industry: "SaaS & DevTools" });
    const founder = makeFounder();

    const result = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    assert.equal(result.componentScores.industryPreference, 100);
  });

  it("penalizes genuine stage mismatches while treating adjacent stages as partial", () => {
    const founder = makeFounder();
    const mismatchCandidate = makeCandidate({ preferredStages: ["pre_seed"] });
    const growthStartup = makeStartup({ stage: "growth" });

    const mismatch = evaluateFounderMatch({
      candidate: mismatchCandidate,
      startup: growthStartup,
      founder,
      startupEvidence: makeStartupEvidence(growthStartup.id),
      founderEvidence: makeFounderEvidence(founder.id, growthStartup.id),
      computedAt: NOW,
    });

    const stageMismatchDim = mismatch.dimensions.find((d) => d.dimension === "stage");
    assert.equal(stageMismatchDim?.availabilityState, "evaluated_mismatch");
    assert.equal(mismatch.componentScores.startupStagePreference, 0);

    const adjacentCandidate = makeCandidate({ preferredStages: ["series_b"] });
    const adjacent = evaluateFounderMatch({
      candidate: adjacentCandidate,
      startup: growthStartup,
      founder,
      startupEvidence: makeStartupEvidence(growthStartup.id),
      founderEvidence: makeFounderEvidence(founder.id, growthStartup.id),
      computedAt: NOW,
    });
    assert.equal(adjacent.componentScores.startupStagePreference, 40);
  });

  it("matches Indian hub locations with canonical aliases and remote support", () => {
    const founder = makeFounder();
    const startup = makeStartup({ hqCity: "Bengaluru" });

    const aliasMatch = evaluateFounderMatch({
      candidate: makeCandidate({ preferredLocations: ["Bangalore"] }),
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });
    assert.equal(aliasMatch.componentScores.locationPreference, 100);

    const remoteMatch = evaluateFounderMatch({
      candidate: makeCandidate({ preferredLocations: ["Remote (India)"] }),
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });
    assert.equal(remoteMatch.componentScores.locationPreference, 60);
  });

  it("labels incomplete and low-coverage profiles as insufficient_data or provisional", () => {
    const emptyCandidate = createEmptyOnboardingProfile();
    const startup = makeStartup();
    const founder = makeFounder();

    const emptyResult = evaluateFounderMatch({
      candidate: emptyCandidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    assert.equal(emptyResult.evidenceCoveragePercentage, 0);
    assert.equal(emptyResult.overallScore, 0);
    assert.equal(emptyResult.confidenceStatus, "insufficient_data");
    assert.equal(emptyResult.candidateId, "local:draft-candidate");

    // Sparse preference-only profile: 15% coverage -> must be provisional even at 100% partial fit
    const sparseCandidate = {
      ...createEmptyOnboardingProfile(),
      fullName: "Sparse User",
      email: "sparse@example.com",
      preferredIndustries: ["SaaS & DevTools"],
    };
    const sparseResult = evaluateFounderMatch({
      candidate: sparseCandidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: makeFounderEvidence(founder.id, startup.id),
      computedAt: NOW,
    });

    assert.equal(sparseResult.evidenceCoveragePercentage, 15);
    assert.equal(sparseResult.confidenceStatus, "provisional");
  });

  it("ignores founder expertise when founder has zero source evidence", () => {
    const candidate = makeCandidate({ skills: ["Python"] });
    const startup = makeStartup({ techStack: [] });
    const founder = makeFounder({
      bioSummary: "Built Python ML infrastructure.",
      backgroundTags: ["Python"],
    });

    const withoutEvidence = evaluateFounderMatch({
      candidate,
      startup,
      founder,
      startupEvidence: makeStartupEvidence(startup.id),
      founderEvidence: [],
      computedAt: NOW,
    });

    // Without founder evidence, founder Python expertise must NOT be used
    assert.equal(withoutEvidence.componentScores.skillsOverlap, null);
  });

  it("ranks by compatibility first, evidence coverage second, then deterministic tie-breaking", () => {
    const candidate = makeCandidate();
    const startupA = makeStartup({
      id: "10000000-0000-4000-8000-000000000201",
      name: "AlphaTech",
      techStack: ["TypeScript", "React", "PostgreSQL"],
    });
    const startupB = makeStartup({
      id: "10000000-0000-4000-8000-000000000202",
      name: "BetaTech",
      techStack: [],
    });
    const founderA = makeFounder({
      id: "20000000-0000-4000-8000-000000000201",
      startupId: startupA.id,
      fullName: "Zoya Khan",
    });
    const founderB = makeFounder({
      id: "20000000-0000-4000-8000-000000000202",
      startupId: startupB.id,
      fullName: "Kabir Sen",
      backgroundTags: [],
      bioSummary: "Co-Founder",
    });

    const matchA = evaluateFounderMatch({
      candidate,
      startup: startupA,
      founder: founderA,
      startupEvidence: makeStartupEvidence(startupA.id),
      founderEvidence: makeFounderEvidence(founderA.id, startupA.id),
      computedAt: NOW,
    });
    const matchB = evaluateFounderMatch({
      candidate,
      startup: startupB,
      founder: founderB,
      startupEvidence: makeStartupEvidence(startupB.id),
      founderEvidence: makeFounderEvidence(founderB.id, startupB.id),
      computedAt: NOW,
    });

    const ranked = rankFounderMatches([
      { match: matchB, founder: founderB, startup: startupB },
      { match: matchA, founder: founderA, startup: startupA },
    ]);

    assert.equal(ranked[0]?.founder.id, founderA.id);
    assert.ok(
      ranked[0]!.match.evidenceCoveragePercentage >=
        ranked[1]!.match.evidenceCoveragePercentage
    );
  });

  it("prevents duplicate founder recommendations across catalog runs and ranking", () => {
    const candidate = makeCandidate();
    const startup = makeStartup();
    const founder = makeFounder();
    const evidence = [
      ...makeStartupEvidence(startup.id),
      ...makeFounderEvidence(founder.id, startup.id),
    ];

    const ranked = buildMatchRecommendationsForCandidate({
      candidate,
      startups: [startup],
      founders: [founder, founder],
      evidence,
      computedAt: NOW,
    });

    assert.equal(ranked.length, 1);
    assert.equal(ranked[0]?.founder.id, founder.id);
  });
});
