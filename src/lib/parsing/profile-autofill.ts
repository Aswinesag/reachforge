import type {
  CandidateExperienceItem,
  CandidateOnboardingProfile,
  CandidateProjectItem,
  ExtractedCvSignals,
} from "../../types";

export interface CvAutofillMergeResult {
  profile: CandidateOnboardingProfile;
  appliedFieldLabels: string[];
}

function mergeUniqueStrings(
  existing: string[],
  incoming: string[],
  max: number
): { merged: string[]; addedCount: number } {
  const merged = [...existing];
  const seen = new Set(existing.map((item) => item.trim().toLowerCase()));
  let addedCount = 0;

  for (const item of incoming) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(clean);
    addedCount += 1;
    if (merged.length >= max) break;
  }

  return { merged, addedCount };
}

function mergeUniqueExperience(
  existing: CandidateExperienceItem[],
  incoming: CandidateExperienceItem[],
  max: number
): { merged: CandidateExperienceItem[]; addedCount: number } {
  const merged = [...existing];
  const seen = new Set(
    existing.map(
      (item) =>
        `${item.role.trim().toLowerCase()}|${item.organization.trim().toLowerCase()}`
    )
  );
  let addedCount = 0;

  for (const item of incoming) {
    const key = `${item.role.trim().toLowerCase()}|${item.organization
      .trim()
      .toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    addedCount += 1;
    if (merged.length >= max) break;
  }

  return { merged, addedCount };
}

function mergeUniqueProjects(
  existing: CandidateProjectItem[],
  incoming: CandidateProjectItem[],
  max: number
): { merged: CandidateProjectItem[]; addedCount: number } {
  const merged = [...existing];
  const seen = new Set(existing.map((item) => item.name.trim().toLowerCase()));
  let addedCount = 0;

  for (const item of incoming) {
    const key = item.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    addedCount += 1;
    if (merged.length >= max) break;
  }

  return { merged, addedCount };
}

/**
 * Automatically fills empty profile fields and merges extracted skills, experience,
 * internships, projects, achievements, and detected preferences without overwriting
 * values already entered by the candidate.
 */
export function mergeExtractedCvSignalsIntoProfile(
  prev: CandidateOnboardingProfile,
  signals: ExtractedCvSignals,
  selectedSkills?: string[]
): CvAutofillMergeResult {
  const appliedFieldLabels: string[] = [];

  let fullName = prev.fullName;
  if (fullName.trim() === "" && signals.detectedFullName) {
    fullName = signals.detectedFullName;
    appliedFieldLabels.push("Full name");
  }

  let email = prev.email;
  if (email.trim() === "" && signals.detectedEmail) {
    email = signals.detectedEmail;
    appliedFieldLabels.push("Email");
  }

  let linkedinUrl = prev.linkedinUrl;
  if (linkedinUrl.trim() === "" && signals.detectedLinkedinUrl) {
    linkedinUrl = signals.detectedLinkedinUrl;
    appliedFieldLabels.push("LinkedIn");
  }

  let githubUrl = prev.githubUrl;
  if (githubUrl.trim() === "" && signals.detectedGithubUrl) {
    githubUrl = signals.detectedGithubUrl;
    appliedFieldLabels.push("GitHub");
  }

  let websiteUrl = prev.websiteUrl;
  if (websiteUrl.trim() === "" && signals.detectedWebsiteUrl) {
    websiteUrl = signals.detectedWebsiteUrl;
    appliedFieldLabels.push("Website");
  }

  const education = { ...prev.education };
  const detectedEdu = signals.detectedEducation;
  let educationUpdated = false;
  if (detectedEdu) {
    if (education.institution.trim() === "" && detectedEdu.institution) {
      education.institution = detectedEdu.institution;
      educationUpdated = true;
    }
    if (education.degree.trim() === "" && detectedEdu.degree) {
      education.degree = detectedEdu.degree;
      educationUpdated = true;
    }
    if (education.fieldOfStudy.trim() === "" && detectedEdu.fieldOfStudy) {
      education.fieldOfStudy = detectedEdu.fieldOfStudy;
      educationUpdated = true;
    }
    if (education.graduationYear === null && detectedEdu.graduationYear !== null) {
      education.graduationYear = detectedEdu.graduationYear;
      educationUpdated = true;
    }
  }
  if (educationUpdated) {
    appliedFieldLabels.push("Education");
  }

  const skillsResult = mergeUniqueStrings(
    prev.skills,
    selectedSkills ?? signals.detectedSkills,
    50
  );
  if (skillsResult.addedCount > 0) {
    appliedFieldLabels.push(`Skills (${skillsResult.addedCount})`);
  }

  const workResult = mergeUniqueExperience(
    prev.workExperience,
    signals.detectedWorkExperience,
    20
  );
  if (workResult.addedCount > 0) {
    appliedFieldLabels.push(`Work experience (${workResult.addedCount})`);
  }

  const internshipResult = mergeUniqueExperience(
    prev.internships,
    signals.detectedInternships,
    20
  );
  if (internshipResult.addedCount > 0) {
    appliedFieldLabels.push(`Internships (${internshipResult.addedCount})`);
  }

  const projectResult = mergeUniqueProjects(
    prev.projects,
    signals.detectedProjects,
    20
  );
  if (projectResult.addedCount > 0) {
    appliedFieldLabels.push(`Projects (${projectResult.addedCount})`);
  }

  const achievementsResult = mergeUniqueStrings(
    prev.achievements,
    signals.detectedAchievements,
    30
  );
  if (achievementsResult.addedCount > 0) {
    appliedFieldLabels.push(`Achievements (${achievementsResult.addedCount})`);
  }

  const rolesResult = mergeUniqueStrings(
    prev.preferredRoles,
    signals.detectedPreferredRoles,
    20
  );
  if (rolesResult.addedCount > 0) {
    appliedFieldLabels.push(`Preferred roles (${rolesResult.addedCount})`);
  }

  const locationsResult = mergeUniqueStrings(
    prev.preferredLocations,
    signals.detectedPreferredLocations,
    20
  );
  if (locationsResult.addedCount > 0) {
    appliedFieldLabels.push(
      `Preferred locations (${locationsResult.addedCount})`
    );
  }

  return {
    profile: {
      ...prev,
      fullName,
      email,
      linkedinUrl,
      githubUrl,
      websiteUrl,
      education,
      skills: skillsResult.merged,
      workExperience: workResult.merged,
      internships: internshipResult.merged,
      projects: projectResult.merged,
      achievements: achievementsResult.merged,
      preferredRoles: rolesResult.merged,
      preferredLocations: locationsResult.merged,
    },
    appliedFieldLabels,
  };
}
