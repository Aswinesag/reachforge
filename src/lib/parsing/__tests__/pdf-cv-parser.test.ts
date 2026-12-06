import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractConservativeCvSignals,
  mergeExtractedCvSignalsIntoProfile,
} from "../index";
import {
  candidateOnboardingProfileSchema,
  createEmptyOnboardingProfile,
} from "../../../types";

const SAMPLE_RESUME_TEXT = `
ANANYA SHARMA
Bengaluru, India | +91 98765 43210 | ananya.sharma@nitk.edu.in
https://linkedin.com/in/ananya-sharma | https://github.com/ananyasharma | https://ananyadev.in

EDUCATION
National Institute of Technology Karnataka (NITK) | 2022 - 2026
B.Tech in Computer Science and Engineering | CGPA: 8.92/10
Delhi Public School | Class XII | 2022

TECHNICAL SKILLS
Languages: TypeScript, Python, SQL, C++
Frameworks & Tools: Next.js, React, Node.js, PostgreSQL, Supabase, Docker, Tailwind CSS

EXPERIENCE
Backend Engineering Intern | Razorpay | May 2024 - Jul 2024
• Built idempotent webhook retry workers in TypeScript and PostgreSQL.
• Reduced P95 queue latency by 34% across internal settlement services.

Full-Stack Developer | Campus Open Source Lab | Aug 2023 - Apr 2024
• Built scheduling dashboards using React, Next.js, and Supabase.

PROJECTS
ReachForge | Next.js, TypeScript, Supabase | https://github.com/ananyasharma/reachforge
• Built a transparent founder outreach platform with verifiable evidence.

ACHIEVEMENTS
• Winner, Smart India Hackathon 2024 (Software Edition)
• Finalist, Razorpay FTX Campus Challenge 2024
`;

describe("Resume Parser & Profile Autofill", () => {
  it("extracts personal, education, skills, work, internships, projects, and achievements", () => {
    const signals = extractConservativeCvSignals(SAMPLE_RESUME_TEXT, 1);

    assert.equal(signals.detectedFullName, "Ananya Sharma");
    assert.equal(signals.detectedEmail, "ananya.sharma@nitk.edu.in");
    assert.equal(
      signals.detectedLinkedinUrl,
      "https://linkedin.com/in/ananya-sharma"
    );
    assert.equal(signals.detectedGithubUrl, "https://github.com/ananyasharma");
    assert.equal(signals.detectedWebsiteUrl, "https://ananyadev.in");

    assert.ok(signals.detectedEducation);
    assert.equal(
      signals.detectedEducation.institution,
      "National Institute of Technology Karnataka (NITK)"
    );
    assert.equal(signals.detectedEducation.degree, "B.Tech");
    assert.equal(
      signals.detectedEducation.fieldOfStudy,
      "Computer Science and Engineering"
    );
    assert.equal(signals.detectedEducation.graduationYear, 2026);

    assert.ok(signals.detectedSkills.includes("TypeScript"));
    assert.ok(signals.detectedSkills.includes("Next.js"));
    assert.ok(signals.detectedSkills.includes("Supabase"));
    assert.equal(signals.detectedSkills.includes("Go"), false);

    assert.equal(signals.detectedInternships.length, 1);
    assert.equal(
      signals.detectedInternships[0]?.role,
      "Backend Engineering Intern"
    );
    assert.equal(signals.detectedInternships[0]?.organization, "Razorpay");
    assert.equal(
      signals.detectedInternships[0]?.period,
      "May 2024 - Jul 2024"
    );

    assert.equal(signals.detectedWorkExperience.length, 1);
    assert.equal(
      signals.detectedWorkExperience[0]?.role,
      "Full-Stack Developer"
    );
    assert.equal(
      signals.detectedWorkExperience[0]?.organization,
      "Campus Open Source Lab"
    );

    assert.equal(signals.detectedProjects.length, 1);
    assert.equal(signals.detectedProjects[0]?.name, "ReachForge");
    assert.equal(
      signals.detectedProjects[0]?.url,
      "https://github.com/ananyasharma/reachforge"
    );
    assert.ok(signals.detectedProjects[0]?.techStack.includes("TypeScript"));

    assert.equal(signals.detectedAchievements.length, 2);
    assert.deepEqual(signals.detectedPreferredLocations, ["Bengaluru"]);
    assert.ok(signals.detectedPreferredRoles.includes("Full-Stack Engineer"));
  });

  it("extracts links from PDF annotation URLs when visible text omits raw URLs", () => {
    const signals = extractConservativeCvSignals(
      "Rohan Mehta\nLinkedIn | GitHub | Portfolio\nExperience\nGo to market strategy",
      1,
      [
        "mailto:rohan@example.dev",
        "https://www.linkedin.com/in/rohan-mehta",
        "https://github.com/rohanmehta",
        "https://rohanmehta.dev",
      ]
    );

    assert.equal(signals.detectedFullName, "Rohan Mehta");
    assert.equal(signals.detectedEmail, "rohan@example.dev");
    assert.equal(
      signals.detectedLinkedinUrl,
      "https://www.linkedin.com/in/rohan-mehta"
    );
    assert.equal(signals.detectedGithubUrl, "https://github.com/rohanmehta");
    assert.equal(signals.detectedWebsiteUrl, "https://rohanmehta.dev");
    assert.equal(signals.detectedSkills.includes("Go"), false);
  });

  it("autofills empty profile fields without overwriting existing user input and satisfies Zod schema", () => {
    const signals = extractConservativeCvSignals(SAMPLE_RESUME_TEXT, 1);
    const empty = createEmptyOnboardingProfile();
    const firstMerge = mergeExtractedCvSignalsIntoProfile(empty, signals);

    assert.equal(firstMerge.profile.fullName, "Ananya Sharma");
    assert.equal(firstMerge.profile.email, "ananya.sharma@nitk.edu.in");
    assert.equal(firstMerge.profile.education.degree, "B.Tech");
    assert.equal(firstMerge.profile.internships.length, 1);
    assert.equal(firstMerge.profile.workExperience.length, 1);
    assert.equal(firstMerge.profile.projects.length, 1);
    assert.equal(firstMerge.profile.achievements.length, 2);
    assert.ok(firstMerge.appliedFieldLabels.includes("Full name"));
    assert.ok(firstMerge.appliedFieldLabels.includes("Education"));

    const validation = candidateOnboardingProfileSchema.safeParse(
      firstMerge.profile
    );
    assert.equal(validation.success, true);

    // Existing manual values are preserved on re-apply
    const edited = {
      ...firstMerge.profile,
      fullName: "Ananya S.",
      skills: ["TypeScript"],
    };
    const secondMerge = mergeExtractedCvSignalsIntoProfile(edited, signals);
    assert.equal(secondMerge.profile.fullName, "Ananya S.");
    assert.equal(secondMerge.profile.internships.length, 1);
    assert.equal(secondMerge.profile.projects.length, 1);
  });
});
