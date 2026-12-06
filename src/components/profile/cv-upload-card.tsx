"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CvParsingError, parseCvPdfFile } from "@/lib/parsing";
import type { CandidateCvMeta, ExtractedCvSignals } from "@/types";

interface CvUploadCardProps {
  cvMeta: CandidateCvMeta;
  onUpdateCvMeta: (nextCv: CandidateCvMeta) => void;
  onApplyExtractedSignals: (
    signals: ExtractedCvSignals,
    selectedSkills?: string[]
  ) => void;
}

export function CvUploadCard({
  cvMeta,
  onUpdateCvMeta,
  onApplyExtractedSignals,
}: CvUploadCardProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [extracting, setExtracting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [signals, setSignals] = React.useState<ExtractedCvSignals | null>(null);
  const [selectedSkills, setSelectedSkills] = React.useState<string[]>([]);
  const [appliedNotice, setAppliedNotice] = React.useState<string | null>(null);

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setExtracting(true);
    setErrorMessage(null);
    setAppliedNotice(null);

    try {
      const extracted = await parseCvPdfFile(file);
      setSignals(extracted);
      setSelectedSkills(extracted.detectedSkills);
      onUpdateCvMeta({
        filename: file.name,
        fileSizeBytes: file.size,
        pageCount: extracted.pageCount,
        rawText: extracted.rawText,
        extractedAt: extracted.extractedAt,
      });
      onApplyExtractedSignals(extracted, extracted.detectedSkills);

      const summaryParts: string[] = [];
      if (extracted.detectedFullName) summaryParts.push("Name");
      if (extracted.detectedEmail) summaryParts.push("Email");
      if (
        extracted.detectedLinkedinUrl ||
        extracted.detectedGithubUrl ||
        extracted.detectedWebsiteUrl
      ) {
        summaryParts.push("Links");
      }
      if (extracted.detectedEducation) summaryParts.push("Education");
      if (extracted.detectedSkills.length > 0) {
        summaryParts.push(`${extracted.detectedSkills.length} skills`);
      }
      if (extracted.detectedWorkExperience.length > 0) {
        summaryParts.push(
          `${extracted.detectedWorkExperience.length} work experience`
        );
      }
      if (extracted.detectedInternships.length > 0) {
        summaryParts.push(
          `${extracted.detectedInternships.length} internship(s)`
        );
      }
      if (extracted.detectedProjects.length > 0) {
        summaryParts.push(`${extracted.detectedProjects.length} project(s)`);
      }
      if (extracted.detectedAchievements.length > 0) {
        summaryParts.push(
          `${extracted.detectedAchievements.length} achievement(s)`
        );
      }

      setAppliedNotice(
        summaryParts.length > 0
          ? `Automatically pulled and filled ${summaryParts.join(", ")} into your profile sections below. Review and click Save Profile.`
          : "Resume text extracted, though structured sections could not be matched automatically. You can review the extracted text and fill fields below."
      );
    } catch (err) {
      const message =
        err instanceof CvParsingError
          ? err.message
          : "Unable to parse PDF file. You can continue filling your profile manually below.";
      setErrorMessage(message);
      setSignals(null);
    } finally {
      setExtracting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill)
        ? prev.filter((item) => item !== skill)
        : [...prev, skill]
    );
  };

  const handleApplyDetected = () => {
    if (!signals) return;
    onApplyExtractedSignals(signals, selectedSkills);
    setAppliedNotice(
      "Re-applied extracted fields to your profile form below. Review and save your changes."
    );
  };

  const handleClearCv = () => {
    setSignals(null);
    setSelectedSkills([]);
    setErrorMessage(null);
    setAppliedNotice(null);
    onUpdateCvMeta({
      filename: null,
      fileSizeBytes: null,
      pageCount: null,
      rawText: "",
      extractedAt: null,
    });
  };

  return (
    <Card id="cv">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>CV Upload &amp; PDF.js Text Extraction</CardTitle>
            <CardDescription className="mt-1">
              Upload a text-based PDF (max 5 MB). Extraction runs locally in your
              browser using PDF.js and only surfaces text explicitly present in
              your document.
            </CardDescription>
          </div>
          {cvMeta.filename && (
            <Badge variant="verified">
              <FileText className="size-3" />
              <span>{cvMeta.filename}</span>
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {cvMeta.filename
                ? `Loaded: ${cvMeta.filename}`
                : "Select a PDF resume or CV"}
            </p>
            <p className="text-xs text-muted-foreground">
              {cvMeta.pageCount
                ? `${cvMeta.pageCount} page(s) · ${cvMeta.rawText.length.toLocaleString()} characters extracted`
                : "Supports .pdf up to 5 MB. If extraction fails, enter fields manually below."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="cv-pdf-upload"
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              disabled={extracting}
              className="sr-only"
            />
            <Button
              type="button"
              variant="outline"
              size="default"
              disabled={extracting}
              onClick={() => fileInputRef.current?.click()}
              className="h-9"
            >
              {extracting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Extracting PDF...</span>
                </>
              ) : (
                <>
                  <Upload className="size-4" />
                  <span>{cvMeta.filename ? "Replace PDF" : "Upload PDF"}</span>
                </>
              )}
            </Button>

            {cvMeta.filename && (
              <Button
                type="button"
                variant="ghost"
                size="default"
                onClick={handleClearCv}
                className="h-9 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-4" />
                <span>Remove</span>
              </Button>
            )}
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-medium">PDF extraction could not complete</p>
              <p>{errorMessage}</p>
            </div>
          </div>
        )}

        {signals && (
          <div className="glass-subtle space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-status-verified-fg" />
                <p className="text-sm font-medium text-foreground">
                  Review Extracted Information
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleApplyDetected}
                className="gap-1.5"
              >
                <Sparkles className="size-3.5" />
                <span>Re-apply Selected Fields</span>
              </Button>
            </div>

            {appliedNotice && (
              <p className="rounded-md border border-status-verified-border bg-status-verified-bg px-3 py-2 text-xs text-status-verified-fg">
                {appliedNotice}
              </p>
            )}

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-md border border-border bg-surface-subtle/50 p-3">
                <p className="font-medium text-foreground">
                  Detected Contact &amp; Education
                </p>
                <ul className="mt-1.5 space-y-1 text-muted-foreground">
                  <li>
                    Name:{" "}
                    <span className="font-mono text-foreground">
                      {signals.detectedFullName ?? "Not detected"}
                    </span>
                  </li>
                  <li>
                    Email:{" "}
                    <span className="font-mono text-foreground">
                      {signals.detectedEmail ?? "Not detected"}
                    </span>
                  </li>
                  <li>
                    LinkedIn:{" "}
                    <span className="font-mono text-foreground">
                      {signals.detectedLinkedinUrl ?? "Not detected"}
                    </span>
                  </li>
                  <li>
                    GitHub:{" "}
                    <span className="font-mono text-foreground">
                      {signals.detectedGithubUrl ?? "Not detected"}
                    </span>
                  </li>
                  <li>
                    Website:{" "}
                    <span className="font-mono text-foreground">
                      {signals.detectedWebsiteUrl ?? "Not detected"}
                    </span>
                  </li>
                  <li>
                    Education:{" "}
                    <span className="font-mono text-foreground">
                      {signals.detectedEducation
                        ? [
                            signals.detectedEducation.degree,
                            signals.detectedEducation.fieldOfStudy,
                            signals.detectedEducation.institution,
                            signals.detectedEducation.graduationYear,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Detected"
                        : "Not detected"}
                    </span>
                  </li>
                  <li>
                    Structured Sections:{" "}
                    <span className="font-mono text-foreground">
                      {signals.detectedWorkExperience.length} work ·{" "}
                      {signals.detectedInternships.length} internships ·{" "}
                      {signals.detectedProjects.length} projects ·{" "}
                      {signals.detectedAchievements.length} achievements
                    </span>
                  </li>
                </ul>
              </div>

              <div className="rounded-md border border-border bg-surface-subtle/50 p-3">
                <p className="font-medium text-foreground">
                  Detected Skills ({signals.detectedSkills.length})
                </p>
                {signals.detectedSkills.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {signals.detectedSkills.map((skill) => {
                      const active = selectedSkills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-primary/50 bg-primary/20 text-white"
                              : "border-white/12 bg-white/[0.04] text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-1.5 text-muted-foreground">
                    No matching skills found in dictionary. Add your skills
                    manually below.
                  </p>
                )}
              </div>
            </div>

            {(signals.educationLines.length > 0 ||
              signals.experienceLines.length > 0 ||
              signals.projectLines.length > 0 ||
              signals.achievementLines.length > 0) && (
              <div className="space-y-2 rounded-md border border-border bg-surface-subtle/40 p-3 text-xs">
                <p className="font-medium text-foreground">
                  Verbatim Section Snippets Found (for manual review)
                </p>
                {signals.educationLines.length > 0 && (
                  <div>
                    <span className="font-medium text-foreground">Education: </span>
                    <span className="text-muted-foreground">
                      {signals.educationLines.slice(0, 3).join(" · ")}
                    </span>
                  </div>
                )}
                {signals.experienceLines.length > 0 && (
                  <div>
                    <span className="font-medium text-foreground">Experience: </span>
                    <span className="text-muted-foreground">
                      {signals.experienceLines.slice(0, 3).join(" · ")}
                    </span>
                  </div>
                )}
                {signals.projectLines.length > 0 && (
                  <div>
                    <span className="font-medium text-foreground">Projects: </span>
                    <span className="text-muted-foreground">
                      {signals.projectLines.slice(0, 3).join(" · ")}
                    </span>
                  </div>
                )}
                {signals.achievementLines.length > 0 && (
                  <div>
                    <span className="font-medium text-foreground">
                      Achievements:{" "}
                    </span>
                    <span className="text-muted-foreground">
                      {signals.achievementLines.slice(0, 3).join(" · ")}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {(cvMeta.rawText.length > 0 || signals !== null) && (
          <div className="space-y-1.5">
            <Label htmlFor="cv-raw-text">
              Extracted CV Text (editable before saving)
            </Label>
            <Textarea
              id="cv-raw-text"
              rows={5}
              value={cvMeta.rawText}
              onChange={(event) =>
                onUpdateCvMeta({
                  ...cvMeta,
                  rawText: event.target.value,
                })
              }
              className="font-mono text-xs leading-relaxed"
              placeholder="Extracted CV text appears here..."
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
