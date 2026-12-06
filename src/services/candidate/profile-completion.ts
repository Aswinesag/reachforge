import type { CandidateOnboardingProfile } from "@/types";

export type ProfileSectionId =
  | "personal"
  | "education"
  | "background"
  | "preferences"
  | "cv";

export type SectionStatus = "complete" | "partial" | "incomplete";

export interface ProfileSectionCompletion {
  id: ProfileSectionId;
  label: string;
  earnedPoints: number;
  maxPoints: number;
  status: SectionStatus;
  missingItems: string[];
}

export interface ProfileCompletionReport {
  percentage: number;
  earnedPoints: number;
  totalPoints: number;
  completedSectionsCount: number;
  totalSectionsCount: number;
  isReadyForDiscovery: boolean;
  sections: ProfileSectionCompletion[];
}

function resolveSectionStatus(earned: number, max: number): SectionStatus {
  if (earned <= 0) return "incomplete";
  if (earned >= max) return "complete";
  return "partial";
}

/**
 * Computes a transparent, uninflated profile completion breakdown summing to 100 points:
 * - Personal details: 20 pts (full name + email = 12, profile link = 8)
 * - Education: 20 pts (institution = 7, degree = 5, field of study = 4, graduation year = 4)
 * - Professional background: 30 pts (skills = 10, work/internship = 10, projects = 6, achievements = 4)
 * - Preferences: 20 pts (roles = 6, industries = 5, stages = 5, locations = 4)
 * - CV document: 10 pts (PDF attached or CV text extracted = 10)
 */
export function calculateProfileCompletion(
  profile: CandidateOnboardingProfile | null
): ProfileCompletionReport {
  if (!profile) {
    const emptySections: ProfileSectionCompletion[] = [
      {
        id: "personal",
        label: "Personal Information",
        earnedPoints: 0,
        maxPoints: 20,
        status: "incomplete",
        missingItems: [
          "Full name",
          "Email address",
          "At least one profile link (LinkedIn, GitHub, or website)",
        ],
      },
      {
        id: "education",
        label: "Education",
        earnedPoints: 0,
        maxPoints: 20,
        status: "incomplete",
        missingItems: [
          "Institution",
          "Degree",
          "Field of study",
          "Graduation year",
        ],
      },
      {
        id: "background",
        label: "Professional Background",
        earnedPoints: 0,
        maxPoints: 30,
        status: "incomplete",
        missingItems: [
          "Skills",
          "Work or internship experience",
          "Projects",
          "Achievements",
        ],
      },
      {
        id: "preferences",
        label: "Outreach Preferences",
        earnedPoints: 0,
        maxPoints: 20,
        status: "incomplete",
        missingItems: [
          "Preferred roles",
          "Preferred industries",
          "Preferred startup stages",
          "Preferred locations",
        ],
      },
      {
        id: "cv",
        label: "CV Upload",
        earnedPoints: 0,
        maxPoints: 10,
        status: "incomplete",
        missingItems: ["Upload a PDF CV or extract CV text"],
      },
    ];

    return {
      percentage: 0,
      earnedPoints: 0,
      totalPoints: 100,
      completedSectionsCount: 0,
      totalSectionsCount: emptySections.length,
      isReadyForDiscovery: false,
      sections: emptySections,
    };
  }

  // 1. Personal (20 pts)
  const personalMissing: string[] = [];
  let personalPoints = 0;

  const hasName = profile.fullName.trim().length >= 2;
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim());

  if (hasName && hasEmail) {
    personalPoints += 12;
  } else {
    if (!hasName) personalMissing.push("Full name");
    if (!hasEmail) personalMissing.push("Valid email address");
  }

  const hasAnyLink =
    profile.linkedinUrl.trim().length > 0 ||
    profile.githubUrl.trim().length > 0 ||
    profile.websiteUrl.trim().length > 0;

  if (hasAnyLink) {
    personalPoints += 8;
  } else {
    personalMissing.push(
      "At least one profile link (LinkedIn, GitHub, or website)"
    );
  }

  // 2. Education (20 pts)
  const educationMissing: string[] = [];
  let educationPoints = 0;

  if (profile.education.institution.trim().length > 0) {
    educationPoints += 7;
  } else {
    educationMissing.push("Institution");
  }

  if (profile.education.degree.trim().length > 0) {
    educationPoints += 5;
  } else {
    educationMissing.push("Degree");
  }

  if (profile.education.fieldOfStudy.trim().length > 0) {
    educationPoints += 4;
  } else {
    educationMissing.push("Field of study");
  }

  if (profile.education.graduationYear !== null) {
    educationPoints += 4;
  } else {
    educationMissing.push("Graduation year");
  }

  // 3. Professional Background (30 pts)
  const backgroundMissing: string[] = [];
  let backgroundPoints = 0;

  if (profile.skills.length > 0) {
    backgroundPoints += 10;
  } else {
    backgroundMissing.push("Skills");
  }

  if (profile.workExperience.length > 0 || profile.internships.length > 0) {
    backgroundPoints += 10;
  } else {
    backgroundMissing.push("Work or internship experience");
  }

  if (profile.projects.length > 0) {
    backgroundPoints += 6;
  } else {
    backgroundMissing.push("Projects");
  }

  if (profile.achievements.length > 0) {
    backgroundPoints += 4;
  } else {
    backgroundMissing.push("Achievements");
  }

  // 4. Preferences (20 pts)
  const preferencesMissing: string[] = [];
  let preferencesPoints = 0;

  if (profile.preferredRoles.length > 0) {
    preferencesPoints += 6;
  } else {
    preferencesMissing.push("Preferred roles");
  }

  if (profile.preferredIndustries.length > 0) {
    preferencesPoints += 5;
  } else {
    preferencesMissing.push("Preferred industries");
  }

  if (profile.preferredStages.length > 0) {
    preferencesPoints += 5;
  } else {
    preferencesMissing.push("Preferred startup stages");
  }

  if (profile.preferredLocations.length > 0) {
    preferencesPoints += 4;
  } else {
    preferencesMissing.push("Preferred locations");
  }

  // 5. CV Document (10 pts)
  const cvMissing: string[] = [];
  let cvPoints = 0;
  const hasCv =
    Boolean(profile.cv.filename && profile.cv.filename.trim().length > 0) ||
    profile.cv.rawText.trim().length > 0;

  if (hasCv) {
    cvPoints += 10;
  } else {
    cvMissing.push("Upload a PDF CV or extract CV text");
  }

  const sections: ProfileSectionCompletion[] = [
    {
      id: "personal",
      label: "Personal Information",
      earnedPoints: personalPoints,
      maxPoints: 20,
      status: resolveSectionStatus(personalPoints, 20),
      missingItems: personalMissing,
    },
    {
      id: "education",
      label: "Education",
      earnedPoints: educationPoints,
      maxPoints: 20,
      status: resolveSectionStatus(educationPoints, 20),
      missingItems: educationMissing,
    },
    {
      id: "background",
      label: "Professional Background",
      earnedPoints: backgroundPoints,
      maxPoints: 30,
      status: resolveSectionStatus(backgroundPoints, 30),
      missingItems: backgroundMissing,
    },
    {
      id: "preferences",
      label: "Outreach Preferences",
      earnedPoints: preferencesPoints,
      maxPoints: 20,
      status: resolveSectionStatus(preferencesPoints, 20),
      missingItems: preferencesMissing,
    },
    {
      id: "cv",
      label: "CV Upload",
      earnedPoints: cvPoints,
      maxPoints: 10,
      status: resolveSectionStatus(cvPoints, 10),
      missingItems: cvMissing,
    },
  ];

  const earnedPoints = sections.reduce((sum, s) => sum + s.earnedPoints, 0);
  const totalPoints = sections.reduce((sum, s) => sum + s.maxPoints, 0);
  const completedSectionsCount = sections.filter(
    (s) => s.status === "complete"
  ).length;

  // Ready for discovery once core identity, skills, and at least one target preference exist
  const isReadyForDiscovery =
    hasName &&
    hasEmail &&
    profile.skills.length > 0 &&
    (profile.preferredRoles.length > 0 || profile.preferredIndustries.length > 0);

  return {
    percentage: Math.round((earnedPoints / totalPoints) * 100),
    earnedPoints,
    totalPoints,
    completedSectionsCount,
    totalSectionsCount: sections.length,
    isReadyForDiscovery,
    sections,
  };
}
