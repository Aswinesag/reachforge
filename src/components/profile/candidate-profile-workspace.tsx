"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { CvUploadCard } from "@/components/profile/cv-upload-card";
import { ProfileCompletionPanel } from "@/components/profile/profile-completion-panel";
import { TagListInput } from "@/components/profile/tag-list-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  calculateProfileCompletion,
  getCandidateProfileRepository,
  type PersistenceMode,
} from "@/services/candidate/candidate.service";
import {
  INDIAN_HUB_LOCATION_OPTIONS,
  INDUSTRY_OPTIONS,
  ROLE_SUGGESTIONS,
  STARTUP_STAGE_OPTIONS,
} from "@/services/discovery/startup-discovery.service";
import {
  candidateOnboardingProfileSchema,
  createEmptyOnboardingProfile,
  type CandidateExperienceItem,
  type CandidateOnboardingProfile,
  type CandidateProjectItem,
  type StartupStage,
} from "@/types";

interface CandidateProfileWorkspaceProps {
  supabaseConfigured: boolean;
}

function makeClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function CandidateProfileWorkspace({
  supabaseConfigured,
}: CandidateProfileWorkspaceProps) {
  const [profile, setProfile] = React.useState<CandidateOnboardingProfile>(
    createEmptyOnboardingProfile
  );
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [persistenceMode, setPersistenceMode] = React.useState<PersistenceMode>(
    supabaseConfigured ? "supabase" : "local_draft"
  );
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [statusBanner, setStatusBanner] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    const repo = getCandidateProfileRepository();

    const load = () => {
      repo.loadProfile().then((result) => {
        if (!active) return;
        if (result.profile) {
          setProfile(result.profile);
        }
        setPersistenceMode(result.mode);
        if (
          result.notice &&
          (result.notice.toLowerCase().includes("failed") ||
            result.notice.toLowerCase().includes("could not"))
        ) {
          setStatusBanner({ type: "error", message: result.notice });
        }
        setLoading(false);
      });
    };

    load();
    const handleAuthChanged = () => load();
    window.addEventListener("reachforge:auth-changed", handleAuthChanged);

    return () => {
      active = false;
      window.removeEventListener("reachforge:auth-changed", handleAuthChanged);
    };
  }, []);

  const completion = React.useMemo(
    () => calculateProfileCompletion(profile),
    [profile]
  );

  const handleApplyCvSignals = (signals: {
    email?: string;
    linkedinUrl?: string;
    githubUrl?: string;
    websiteUrl?: string;
    skills?: string[];
  }) => {
    setProfile((prev) => {
      const mergedSkills = [...prev.skills];
      for (const skill of signals.skills ?? []) {
        if (
          !mergedSkills.some(
            (existing) => existing.toLowerCase() === skill.toLowerCase()
          )
        ) {
          mergedSkills.push(skill);
        }
      }

      return {
        ...prev,
        email: prev.email.trim() === "" && signals.email ? signals.email : prev.email,
        linkedinUrl:
          prev.linkedinUrl.trim() === "" && signals.linkedinUrl
            ? signals.linkedinUrl
            : prev.linkedinUrl,
        githubUrl:
          prev.githubUrl.trim() === "" && signals.githubUrl
            ? signals.githubUrl
            : prev.githubUrl,
        websiteUrl:
          prev.websiteUrl.trim() === "" && signals.websiteUrl
            ? signals.websiteUrl
            : prev.websiteUrl,
        skills: mergedSkills,
      };
    });
  };

  const addExperience = (kind: "workExperience" | "internships") => {
    const newItem: CandidateExperienceItem = {
      id: makeClientId(),
      role: "",
      organization: "",
      period: "",
      highlights: "",
    };
    setProfile((prev) => ({
      ...prev,
      [kind]: [...prev[kind], newItem],
    }));
  };

  const updateExperience = (
    kind: "workExperience" | "internships",
    id: string,
    patch: Partial<CandidateExperienceItem>
  ) => {
    setProfile((prev) => ({
      ...prev,
      [kind]: prev[kind].map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const removeExperience = (
    kind: "workExperience" | "internships",
    id: string
  ) => {
    setProfile((prev) => ({
      ...prev,
      [kind]: prev[kind].filter((item) => item.id !== id),
    }));
  };

  const addProject = () => {
    const newProject: CandidateProjectItem = {
      id: makeClientId(),
      name: "",
      summary: "",
      techStack: [],
      url: "",
    };
    setProfile((prev) => ({
      ...prev,
      projects: [...prev.projects, newProject],
    }));
  };

  const updateProject = (
    id: string,
    patch: Partial<CandidateProjectItem>
  ) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const removeProject = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.filter((item) => item.id !== id),
    }));
  };

  const toggleStage = (stage: StartupStage) => {
    setProfile((prev) => ({
      ...prev,
      preferredStages: prev.preferredStages.includes(stage)
        ? prev.preferredStages.filter((s) => s !== stage)
        : [...prev.preferredStages, stage],
    }));
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusBanner(null);
    setFieldErrors({});

    const parsed = candidateOnboardingProfileSchema.safeParse(profile);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setStatusBanner({
        type: "error",
        message:
          parsed.error.issues[0]?.message ??
          "Please fix the highlighted validation errors before saving.",
      });
      return;
    }

    setSaving(true);
    try {
      const repo = getCandidateProfileRepository();
      const saved = await repo.saveProfile(parsed.data);
      setProfile(saved.profile);
      setPersistenceMode(saved.mode);
      setStatusBanner({
        type: "success",
        message:
          saved.notice ??
          `Profile saved (${new Date(saved.updatedAt).toLocaleTimeString()}).`,
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not save your profile. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const repo = getCandidateProfileRepository();
    await repo.clearProfile();
    setProfile(createEmptyOnboardingProfile());
    setFieldErrors({});
    setStatusBanner({
      type: "success",
      message: "Cleared local profile draft.",
    });
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Loading candidate profile...</span>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSave}
        noValidate
        className="space-y-6 lg:col-span-8"
      >
        {/* Status & Persistence Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Candidate Onboarding Profile
              </h2>
              <Badge
                variant={persistenceMode === "supabase" ? "verified" : "inferred"}
              >
                {persistenceMode === "supabase"
                  ? "Supabase Connected"
                  : "Local Draft Mode"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {persistenceMode === "supabase"
                ? "Validates with Zod and syncs via the Supabase candidate adapter."
                : "Supabase credentials are not configured. Drafts persist in browser local storage only."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
              disabled={saving}
            >
              <RotateCcw className="size-3.5" />
              <span>Clear Draft</span>
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="size-3.5" />
                  <span>Save Profile</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {statusBanner && (
          <div
            role={statusBanner.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2.5 rounded-md border p-3.5 text-xs ${
              statusBanner.type === "error"
                ? "border-destructive/30 bg-destructive/5 text-destructive"
                : "border-status-verified-border bg-status-verified-bg text-status-verified-fg"
            }`}
          >
            {statusBanner.type === "error" ? (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
        )}

        {/* Section 1: CV Upload */}
        <CvUploadCard
          cvMeta={profile.cv}
          onUpdateCvMeta={(nextCv) =>
            setProfile((prev) => ({ ...prev, cv: nextCv }))
          }
          onApplyExtractedSignals={handleApplyCvSignals}
        />

        {/* Section 2: Personal Details */}
        <Card id="personal">
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            <CardDescription>
              Your contact details and public engineering/career profiles.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fullName">Full name *</Label>
              <Input
                id="fullName"
                value={profile.fullName}
                aria-invalid={Boolean(fieldErrors.fullName)}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, fullName: e.target.value }))
                }
                placeholder="e.g. Ananya Sharma"
              />
              {fieldErrors.fullName && (
                <p className="text-[11px] text-destructive">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                value={profile.email}
                aria-invalid={Boolean(fieldErrors.email)}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="you@example.com"
              />
              {fieldErrors.email && (
                <p className="text-[11px] text-destructive">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="linkedinUrl">LinkedIn URL</Label>
              <Input
                id="linkedinUrl"
                type="url"
                value={profile.linkedinUrl}
                aria-invalid={Boolean(fieldErrors.linkedinUrl)}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    linkedinUrl: e.target.value,
                  }))
                }
                placeholder="https://linkedin.com/in/username"
              />
              {fieldErrors.linkedinUrl && (
                <p className="text-[11px] text-destructive">
                  {fieldErrors.linkedinUrl}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="githubUrl">GitHub URL</Label>
              <Input
                id="githubUrl"
                type="url"
                value={profile.githubUrl}
                aria-invalid={Boolean(fieldErrors.githubUrl)}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, githubUrl: e.target.value }))
                }
                placeholder="https://github.com/username"
              />
              {fieldErrors.githubUrl && (
                <p className="text-[11px] text-destructive">
                  {fieldErrors.githubUrl}
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="websiteUrl">Personal website / portfolio</Label>
              <Input
                id="websiteUrl"
                type="url"
                value={profile.websiteUrl}
                aria-invalid={Boolean(fieldErrors.websiteUrl)}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    websiteUrl: e.target.value,
                  }))
                }
                placeholder="https://yourdomain.dev"
              />
              {fieldErrors.websiteUrl && (
                <p className="text-[11px] text-destructive">
                  {fieldErrors.websiteUrl}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Education */}
        <Card id="education">
          <CardHeader>
            <CardTitle>Education</CardTitle>
            <CardDescription>
              Academic institution, degree, field of study, and graduation year.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="institution">Institution</Label>
              <Input
                id="institution"
                value={profile.education.institution}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    education: {
                      ...prev.education,
                      institution: e.target.value,
                    },
                  }))
                }
                placeholder="e.g. NIT Karnataka / IIIT Hyderabad"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="degree">Degree</Label>
              <Input
                id="degree"
                value={profile.education.degree}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    education: { ...prev.education, degree: e.target.value },
                  }))
                }
                placeholder="e.g. B.Tech / B.E. / M.Sc."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fieldOfStudy">Field of study</Label>
              <Input
                id="fieldOfStudy"
                value={profile.education.fieldOfStudy}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    education: {
                      ...prev.education,
                      fieldOfStudy: e.target.value,
                    },
                  }))
                }
                placeholder="e.g. Computer Science & Engineering"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="graduationYear">Graduation year</Label>
              <Input
                id="graduationYear"
                type="number"
                min={1980}
                max={2040}
                value={profile.education.graduationYear ?? ""}
                aria-invalid={Boolean(fieldErrors["education.graduationYear"])}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  setProfile((prev) => ({
                    ...prev,
                    education: {
                      ...prev.education,
                      graduationYear: raw === "" ? null : Number(raw),
                    },
                  }));
                }}
                placeholder="e.g. 2026"
              />
              {fieldErrors["education.graduationYear"] && (
                <p className="text-[11px] text-destructive">
                  {fieldErrors["education.graduationYear"]}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Section 4: Professional Background */}
        <Card id="background">
          <CardHeader>
            <CardTitle>Professional Background</CardTitle>
            <CardDescription>
              Skills, work experience, internships, projects, and measurable
              achievements used for founder compatibility matching.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <TagListInput
              id="skills"
              label="Skills"
              placeholder="Add a technical or domain skill (e.g. TypeScript, PostgreSQL)"
              values={profile.skills}
              onChange={(skills) => setProfile((prev) => ({ ...prev, skills }))}
              suggestions={[
                "TypeScript",
                "React",
                "Next.js",
                "Python",
                "PostgreSQL",
                "Node.js",
              ]}
            />

            {/* Work Experience */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Work Experience
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Full-time or freelance engineering/product roles.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addExperience("workExperience")}
                >
                  <Plus className="size-3.5" />
                  <span>Add Role</span>
                </Button>
              </div>

              {profile.workExperience.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-surface-subtle/40 p-3 text-xs text-muted-foreground">
                  No work experience entries added.
                </p>
              ) : (
                <div className="space-y-3">
                  {profile.workExperience.map((item, idx) => (
                    <div
                      key={item.id}
                      className="space-y-3 rounded-md border border-border bg-surface-subtle/40 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground">
                          Role #{idx + 1}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() =>
                            removeExperience("workExperience", item.id)
                          }
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                          <span>Remove</span>
                        </Button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label htmlFor={`work-role-${item.id}`}>Role *</Label>
                          <Input
                            id={`work-role-${item.id}`}
                            value={item.role}
                            aria-invalid={Boolean(
                              fieldErrors[`workExperience.${idx}.role`]
                            )}
                            onChange={(e) =>
                              updateExperience("workExperience", item.id, {
                                role: e.target.value,
                              })
                            }
                            placeholder="Software Engineer"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`work-org-${item.id}`}>
                            Company *
                          </Label>
                          <Input
                            id={`work-org-${item.id}`}
                            value={item.organization}
                            aria-invalid={Boolean(
                              fieldErrors[`workExperience.${idx}.organization`]
                            )}
                            onChange={(e) =>
                              updateExperience("workExperience", item.id, {
                                organization: e.target.value,
                              })
                            }
                            placeholder="Company name"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`work-period-${item.id}`}>
                            Period
                          </Label>
                          <Input
                            id={`work-period-${item.id}`}
                            value={item.period}
                            onChange={(e) =>
                              updateExperience("workExperience", item.id, {
                                period: e.target.value,
                              })
                            }
                            placeholder="Jun 2025 – Present"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`work-highlights-${item.id}`}>
                          Highlights
                        </Label>
                        <Textarea
                          id={`work-highlights-${item.id}`}
                          rows={2}
                          value={item.highlights}
                          onChange={(e) =>
                            updateExperience("workExperience", item.id, {
                              highlights: e.target.value,
                            })
                          }
                          placeholder="Key systems built, ownership, or measurable outcomes"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Internships */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Internship Experience
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Startup, research, or industry internships.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addExperience("internships")}
                >
                  <Plus className="size-3.5" />
                  <span>Add Internship</span>
                </Button>
              </div>

              {profile.internships.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-surface-subtle/40 p-3 text-xs text-muted-foreground">
                  No internship entries added.
                </p>
              ) : (
                <div className="space-y-3">
                  {profile.internships.map((item, idx) => (
                    <div
                      key={item.id}
                      className="space-y-3 rounded-md border border-border bg-surface-subtle/40 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground">
                          Internship #{idx + 1}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() =>
                            removeExperience("internships", item.id)
                          }
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                          <span>Remove</span>
                        </Button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label htmlFor={`intern-role-${item.id}`}>
                            Role *
                          </Label>
                          <Input
                            id={`intern-role-${item.id}`}
                            value={item.role}
                            aria-invalid={Boolean(
                              fieldErrors[`internships.${idx}.role`]
                            )}
                            onChange={(e) =>
                              updateExperience("internships", item.id, {
                                role: e.target.value,
                              })
                            }
                            placeholder="Backend Intern"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`intern-org-${item.id}`}>
                            Organization *
                          </Label>
                          <Input
                            id={`intern-org-${item.id}`}
                            value={item.organization}
                            aria-invalid={Boolean(
                              fieldErrors[`internships.${idx}.organization`]
                            )}
                            onChange={(e) =>
                              updateExperience("internships", item.id, {
                                organization: e.target.value,
                              })
                            }
                            placeholder="Startup or lab"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`intern-period-${item.id}`}>
                            Period
                          </Label>
                          <Input
                            id={`intern-period-${item.id}`}
                            value={item.period}
                            onChange={(e) =>
                              updateExperience("internships", item.id, {
                                period: e.target.value,
                              })
                            }
                            placeholder="May – Jul 2025"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`intern-highlights-${item.id}`}>
                          Highlights
                        </Label>
                        <Textarea
                          id={`intern-highlights-${item.id}`}
                          rows={2}
                          value={item.highlights}
                          onChange={(e) =>
                            updateExperience("internships", item.id, {
                              highlights: e.target.value,
                            })
                          }
                          placeholder="What you shipped and technologies used"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Projects */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Projects
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Notable engineering, product, or open-source builds.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addProject}
                >
                  <Plus className="size-3.5" />
                  <span>Add Project</span>
                </Button>
              </div>

              {profile.projects.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-surface-subtle/40 p-3 text-xs text-muted-foreground">
                  No projects added.
                </p>
              ) : (
                <div className="space-y-3">
                  {profile.projects.map((project, idx) => (
                    <div
                      key={project.id}
                      className="space-y-3 rounded-md border border-border bg-surface-subtle/40 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground">
                          Project #{idx + 1}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => removeProject(project.id)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                          <span>Remove</span>
                        </Button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor={`project-name-${project.id}`}>
                            Project name *
                          </Label>
                          <Input
                            id={`project-name-${project.id}`}
                            value={project.name}
                            aria-invalid={Boolean(
                              fieldErrors[`projects.${idx}.name`]
                            )}
                            onChange={(e) =>
                              updateProject(project.id, {
                                name: e.target.value,
                              })
                            }
                            placeholder="Project title"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`project-url-${project.id}`}>
                            Repository or live URL
                          </Label>
                          <Input
                            id={`project-url-${project.id}`}
                            type="url"
                            value={project.url}
                            aria-invalid={Boolean(
                              fieldErrors[`projects.${idx}.url`]
                            )}
                            onChange={(e) =>
                              updateProject(project.id, { url: e.target.value })
                            }
                            placeholder="https://github.com/..."
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`project-summary-${project.id}`}>
                          Summary
                        </Label>
                        <Textarea
                          id={`project-summary-${project.id}`}
                          rows={2}
                          value={project.summary}
                          onChange={(e) =>
                            updateProject(project.id, {
                              summary: e.target.value,
                            })
                          }
                          placeholder="Problem solved, architecture, or metrics"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`project-tech-${project.id}`}>
                          Tech stack (comma-separated)
                        </Label>
                        <Input
                          id={`project-tech-${project.id}`}
                          value={project.techStack.join(", ")}
                          onChange={(e) =>
                            updateProject(project.id, {
                              techStack: e.target.value
                                .split(",")
                                .map((part) => part.trim())
                                .filter((part) => part.length > 0),
                            })
                          }
                          placeholder="Next.js, TypeScript, Supabase"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Achievements */}
            <div className="border-t border-border pt-4">
              <TagListInput
                id="achievements"
                label="Achievements & Recognition"
                placeholder="e.g. SIH Finalist 2025, Open-source contributor to..."
                values={profile.achievements}
                onChange={(achievements) =>
                  setProfile((prev) => ({ ...prev, achievements }))
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 5: Preferences */}
        <Card id="preferences">
          <CardHeader>
            <CardTitle>Outreach Preferences</CardTitle>
            <CardDescription>
              Target roles, Indian startup sectors, funding stages, and
              locations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <TagListInput
              id="preferredRoles"
              label="Preferred roles"
              placeholder="Add a role (e.g. Founding Engineer)"
              values={profile.preferredRoles}
              onChange={(preferredRoles) =>
                setProfile((prev) => ({ ...prev, preferredRoles }))
              }
              suggestions={ROLE_SUGGESTIONS}
            />

            <TagListInput
              id="preferredIndustries"
              label="Preferred industries"
              placeholder="Add an industry (e.g. Fintech, SaaS)"
              values={profile.preferredIndustries}
              onChange={(preferredIndustries) =>
                setProfile((prev) => ({ ...prev, preferredIndustries }))
              }
              suggestions={INDUSTRY_OPTIONS}
            />

            <div className="space-y-2">
              <Label>Preferred startup stages</Label>
              <div className="flex flex-wrap gap-2">
                {STARTUP_STAGE_OPTIONS.map((stage) => {
                  const selected = profile.preferredStages.includes(
                    stage.value
                  );
                  return (
                    <button
                      key={stage.value}
                      type="button"
                      onClick={() => toggleStage(stage.value)}
                      aria-pressed={selected}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-muted"
                      }`}
                    >
                      {stage.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <TagListInput
              id="preferredLocations"
              label="Preferred locations"
              placeholder="Add a city or Remote (e.g. Bengaluru)"
              values={profile.preferredLocations}
              onChange={(preferredLocations) =>
                setProfile((prev) => ({ ...prev, preferredLocations }))
              }
              suggestions={INDIAN_HUB_LOCATION_OPTIONS}
            />
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3 pb-4">
          <Button type="submit" disabled={saving} className="h-9 px-5">
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Saving Profile...</span>
              </>
            ) : (
              <>
                <Save className="size-4" />
                <span>Save Candidate Profile</span>
              </>
            )}
          </Button>
        </div>
      </form>

      {/* Right Column: Live Profile Completion */}
      <aside className="lg:col-span-4">
        <ProfileCompletionPanel completion={completion} />
      </aside>
    </div>
  );
}
